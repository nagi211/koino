-- The daily "Koino" bot post. The hard problem here isn't posting as the bot
-- — it's that Supabase exposes any function granted to anon/authenticated
-- directly over its own REST API, with the public anon key, completely
-- independent of this app's own routes. If this function took the post's
-- body/media_url as plain parameters, anyone who ever opened devtools on the
-- site could call it themselves and post arbitrary content AS @koino,
-- impersonating the one account every member is likely to trust by default.
--
-- So the actual content isn't a parameter here at all — the caller (a
-- Vercel Cron-triggered route, see apps/web/app/api/daily-bot-post/route.ts)
-- picks today's verse/photo/caption itself and passes the finished text, but
-- this function won't act on it without a secret that's never committed to
-- git: it lives only in this table (no RLS policies at all, so nothing can
-- read it over the API — same "enabled, zero policies" pattern as
-- signup_attempts in 0043) and in a matching Vercel env var. Even if that
-- secret ever leaked, the 20-hour cooldown below caps the damage to one
-- extra post.
create table bot_secrets (
  key text primary key,
  value text not null
);
alter table bot_secrets enable row level security;

create function create_daily_bot_post(p_body text, p_media_url text, p_secret text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bot_id uuid;
  v_expected_secret text;
  v_last_post_at timestamptz;
  v_new_id uuid;
begin
  select value into v_expected_secret from bot_secrets where key = 'daily_post_secret';
  if v_expected_secret is null or p_secret <> v_expected_secret then
    raise exception 'forbidden';
  end if;

  select id into v_bot_id from profiles where username = 'koino';
  if v_bot_id is null then
    raise exception 'bot profile not found';
  end if;

  select max(created_at) into v_last_post_at from posts where author_id = v_bot_id;
  if v_last_post_at is not null and v_last_post_at > now() - interval '20 hours' then
    raise exception 'the bot already posted recently';
  end if;

  insert into posts (author_id, type, body, media_url, audience)
  values (v_bot_id, case when p_media_url is not null then 'image' else 'text' end, p_body, p_media_url, 'public')
  returning id into v_new_id;

  return v_new_id;
end;
$$;

grant execute on function create_daily_bot_post(text, text, text) to anon, authenticated;
