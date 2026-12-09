export type SocialWebhookResult = { ok: true } | { ok: false; error: string };

/**
 * Hands the day's post off to an external automation (Make.com, or whatever
 * replaces it later) which fans it out to Facebook/Instagram/etc. — Koino
 * itself only needs to know one webhook URL, not each platform's own API.
 *
 * Deliberately never throws — the automation being down or misconfigured
 * shouldn't take down the Koino post itself, which is the half of this that
 * actually matters to the app's own members. The caller logs/surfaces
 * `error` without failing the overall request.
 */
export async function notifySocialAutomation(
  imageUrl: string,
  caption: string,
  reference: string,
  hashtags: string
): Promise<SocialWebhookResult> {
  const webhookUrl = process.env.MAKE_WEBHOOK_URL;
  if (!webhookUrl) {
    return { ok: false, error: "Social automation isn't configured (missing MAKE_WEBHOOK_URL)" };
  }

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // `hashtags` is a separate field, not appended into `caption` — Facebook's
      // own algorithm doesn't use hashtags for discovery the way Instagram/TikTok
      // do, so the Facebook module maps `caption` only; a future Instagram/TikTok
      // module maps `caption + hashtags` instead, without any Koino-side branching.
      body: JSON.stringify({ imageUrl, caption, reference, hashtags }),
    });
    if (!res.ok) return { ok: false, error: `Webhook returned ${res.status}` };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Couldn't reach the automation webhook" };
  }
}
