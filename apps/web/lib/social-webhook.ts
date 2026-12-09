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
export async function notifySocialAutomation(imageUrl: string, caption: string, reference: string): Promise<SocialWebhookResult> {
  const webhookUrl = process.env.MAKE_WEBHOOK_URL;
  if (!webhookUrl) {
    return { ok: false, error: "Social automation isn't configured (missing MAKE_WEBHOOK_URL)" };
  }

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageUrl, caption, reference }),
    });
    if (!res.ok) return { ok: false, error: `Webhook returned ${res.status}` };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Couldn't reach the automation webhook" };
  }
}
