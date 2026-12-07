// Graph API version — Meta deprecates versions roughly every two years;
// bump this if Facebook posting starts failing with an "unsupported
// version" style error down the line.
const GRAPH_API_VERSION = "v21.0";

export type FacebookPostResult = { ok: true; postId: string } | { ok: false; error: string };

/**
 * Publishes a photo-by-URL post to a Facebook Page. Facebook fetches the
 * image itself from `photoUrl` server-side — it must already be a public,
 * stable URL (the same verse-card URL used for the Koino post works as-is).
 *
 * Deliberately never throws — a Facebook outage or an expired token
 * shouldn't take down the Koino post itself, which is the half of this that
 * actually matters to the app's own members. The caller logs/surfaces
 * `error` without failing the overall request.
 */
export async function postPhotoToFacebookPage(photoUrl: string, message: string): Promise<FacebookPostResult> {
  const pageId = process.env.FACEBOOK_PAGE_ID;
  const accessToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN;
  if (!pageId || !accessToken) {
    return { ok: false, error: "Facebook posting isn't configured (missing FACEBOOK_PAGE_ID or FACEBOOK_PAGE_ACCESS_TOKEN)" };
  }

  const url = new URL(`https://graph.facebook.com/${GRAPH_API_VERSION}/${pageId}/photos`);
  url.searchParams.set("url", photoUrl);
  url.searchParams.set("message", message);
  url.searchParams.set("access_token", accessToken);

  try {
    const res = await fetch(url, { method: "POST" });
    const data = (await res.json()) as { id?: string; post_id?: string; error?: { message?: string } };
    if (!res.ok || data.error) {
      return { ok: false, error: data.error?.message ?? `Facebook API returned ${res.status}` };
    }
    return { ok: true, postId: data.post_id ?? data.id ?? "" };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Couldn't reach Facebook's API" };
  }
}
