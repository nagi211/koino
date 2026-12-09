import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { fetchEsvVerse } from "@/lib/esv-verse";
import { notifySocialAutomation } from "@/lib/social-webhook";
import type { Database } from "@koino/core";

// Just citations — not copyrighted text — the actual wording is always
// fetched live from the ESV API below, never hand-transcribed here.
const VERSES = [
  "Philippians 4:13", "Psalm 23:1", "Jeremiah 29:11", "Romans 8:28", "Isaiah 41:10",
  "Psalm 46:1", "Proverbs 3:5-6", "Matthew 11:28", "John 3:16", "1 Corinthians 13:4-7",
  "Psalm 118:24", "Lamentations 3:22-23", "2 Corinthians 12:9", "Psalm 34:18", "Philippians 4:6-7",
  "Joshua 1:9", "Psalm 27:1", "Nahum 1:7", "Psalm 121:1-2", "Isaiah 40:31",
  "Matthew 6:34", "Psalm 37:4", "Proverbs 17:22", "Romans 15:13", "1 Peter 5:7",
  "Psalm 139:14", "Galatians 6:9", "Hebrews 13:5", "Psalm 16:11", "Colossians 3:23",
  "1 Thessalonians 5:16-18", "Psalm 73:26", "Isaiah 43:2", "Matthew 5:14-16", "Psalm 103:2-5",
  "Philippians 1:6", "Deuteronomy 31:6",
];

// picsum.photos — every photo is free to use, no attribution required. A
// seed only guarantees a stable, always-available image; it doesn't
// guarantee the subject matter, so these lean on nature/calm-sounding words
// as a nudge rather than a promise. Swap in your own uploaded photo URLs
// here any time you'd rather rotate through real curated pictures.
const PHOTO_SEEDS = [
  "sunrise1", "ocean2", "mountains3", "forest4", "meadow5", "clouds6", "lake7", "valley8",
  "horizon9", "garden10", "waterfall11", "hills12", "seashore13", "countryside14", "riverbank15",
  "wildflowers16", "dawnlight17", "treeline18", "calmwaters19", "goldenhour20", "quietpath21",
  "skyline22", "pinewoods23", "serenity24",
];

const REFLECTIONS = [
  "Whatever today holds, you don't have to carry it alone.",
  "Someone needs exactly the kindness you have to give today — don't hold back.",
  "Rest is not giving up. It's trusting that God is still working while you breathe.",
  "A small act of grace today could be the answer to someone else's quiet prayer.",
  "You are allowed to start over as many times as you need to.",
  "Gratitude turns what we have into enough.",
  "God's timing has never once needed your permission — and it has never once been late.",
  "Today, choose one person to encourage. It costs you nothing and it might change their whole day.",
  "You are not behind. You are exactly where grace is meeting you.",
  "Forgiveness is a gift you give yourself first.",
  "The same God who made galaxies is paying attention to you today.",
  "Small, faithful things done with love are never wasted.",
  "Your weakness is not the end of the story — it's where grace shows up loudest.",
  "Peace isn't the absence of a storm. It's a Person standing in the boat with you.",
  "Somebody today needs to hear: you are not forgotten.",
];

const KINDNESS_PROMPTS = [
  "text someone \"thinking of you\" for no reason at all.",
  "pay for the person behind you in line.",
  "write down three things you're grateful for before you sleep.",
  "call (don't text) someone you miss.",
  "give a genuine compliment to a stranger.",
  "forgive one small thing you've been holding onto.",
  "leave a kind note somewhere someone will find it.",
  "check in on someone who's been quiet lately.",
  "say \"thank you\" to someone who doesn't expect it.",
  "spend five minutes in silence before you pick up your phone.",
];

// The bot's own day boundary is Manila time (UTC+8, no DST), matching when
// the cron actually fires (22:00 UTC = 6:00 AM Manila) — using plain UTC
// here would occasionally pick "yesterday's" index right at the boundary.
function dayOfYearInManila(): number {
  const manila = new Date(Date.now() + 8 * 60 * 60 * 1000);
  const start = Date.UTC(manila.getUTCFullYear(), 0, 1);
  return Math.floor((manila.getTime() - start) / 86400000);
}

// Stateless anon-key client — this is a server-to-server cron call with no
// user session, so there's no cookies/SSR context to carry. The actual
// privileged work (checking the secret, picking the bot's own id, writing
// the post) happens inside the SECURITY DEFINER function, not via this
// client's own permissions — same shape as api/signup-guard/route.ts.
function anonClient() {
  return createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
}

export async function GET(request: NextRequest) {
  const auth = request.headers.get("authorization");
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const botSecret = process.env.BOT_POST_SECRET;
  if (!botSecret || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return NextResponse.json({ error: "Daily bot post isn't fully configured" }, { status: 500 });
  }

  const day = dayOfYearInManila();
  const reference = VERSES[day % VERSES.length];
  const photoUrl = `https://picsum.photos/seed/${PHOTO_SEEDS[day % PHOTO_SEEDS.length]}/1080/1350`;
  const reflection = REFLECTIONS[day % REFLECTIONS.length];
  const kindness = KINDNESS_PROMPTS[day % KINDNESS_PROMPTS.length];

  let verse: Awaited<ReturnType<typeof fetchEsvVerse>>;
  try {
    verse = await fetchEsvVerse(reference);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Verse lookup failed" }, { status: 502 });
  }

  // The verse itself is rendered directly onto the photo (see
  // api/verse-card/route.tsx) rather than only living in the caption below
  // it — a quote card, not a plain stock photo with the verse as an
  // afterthought. The caption carries what the image can't: a human
  // reflection and a concrete kindness prompt.
  //
  // Must be absolute, not root-relative — Next's built-in image optimizer
  // rejects ANY local (root-relative) src that has a query string at all
  // (confirmed: the same path with no query string works, with one doesn't),
  // so this has to go through the external-image path instead, which does
  // handle query strings correctly — same way *.supabase.co and
  // picsum.photos are already allow-listed in next.config.ts.
  //
  // The domain must be the stable production one, hardcoded — NOT derived
  // from the incoming request's own origin. A Vercel Cron-triggered request
  // doesn't necessarily arrive on the custom/production domain; it can hit
  // that specific deployment's own unique per-deployment URL instead (e.g.
  // koino-<hash>-nagi211s-projects.vercel.app), which isn't allow-listed in
  // next.config.ts and isn't guaranteed to keep responding long-term either
  // — confirmed live: the first real (non-manual) cron firing produced a
  // media_url on exactly that kind of URL, and the image broke everywhere.
  const SITE_URL = "https://koino-web.vercel.app";
  //
  // `v` is a bare cache-buster, never read by the verse-card route itself —
  // Next's /_next/image optimizer caches each (url, width, quality)
  // combination independently and honors verse-card's long immutable
  // cache-control, so a rendering change doesn't invalidate every width
  // bucket on its own; only a change to the URL itself does. Bump this
  // whenever verse-card's output changes, so every width Next has ever
  // cached for a given day's exact text/reference/photo gets a fresh key
  // instead of silently keeping whatever was cached the first time that
  // combination was ever requested.
  const CARD_VERSION = "2";
  const cardParams = new URLSearchParams({ text: verse.text, reference: verse.reference, photo: photoUrl, v: CARD_VERSION });
  const cardUrl = new URL(`/api/verse-card?${cardParams.toString()}`, SITE_URL).toString();

  const body = `${reflection}\n\n💛 Try this today: ${kindness}`;
  // Not used in Facebook's own module mapping — kept for when an
  // Instagram/TikTok module gets added in Make, where hashtags actually help
  // with discovery, unlike on Facebook.
  const hashtags = "#DailyVerse #Encouragement #BibleVerse #Koino #FaithInspired";

  const { data, error } = await anonClient().rpc("create_daily_bot_post", {
    p_body: body,
    p_media_url: cardUrl,
    p_secret: botSecret,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Best-effort, after the Koino post already exists — the automation being
  // down or misconfigured should never roll back or block the post that
  // actually matters to Koino's own members. Same image/caption everywhere;
  // Make.com (or whatever replaces it) owns fanning this out per platform.
  const social = await notifySocialAutomation(cardUrl, body, verse.reference, hashtags);

  return NextResponse.json({ ok: true, postId: data, reference: verse.reference, social });
}
