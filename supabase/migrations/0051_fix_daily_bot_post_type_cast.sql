-- 0050's create_daily_bot_post failed at runtime: `case when ... then 'image'
-- else 'text' end` resolves to plain text (CASE infers the common type of its
-- branches), and assigning that to posts.type (a post_type enum) needs an
-- explicit cast — a bare string literal gets Postgres's implicit literal-to-
-- enum cast, but a CASE expression's result doesn't.
create or replace function create_daily_bot_post(p_body text, p_media_url text, p_secret text)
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
  values (
    v_bot_id,
    (case when p_media_url is not null then 'image' else 'text' end)::post_type,
    p_body,
    p_media_url,
    'public'
  )
  returning id into v_new_id;

  return v_new_id;
end;
$$;
