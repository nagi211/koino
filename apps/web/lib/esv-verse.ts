const ESV_API_URL = "https://api.esv.org/v3/passage/text/";

export type EsvVerseResult = { reference: string; text: string; translation: "esv" };

/**
 * Shared with apps/web/app/api/esv-verse/route.ts — kept as one function so
 * the daily bot post (apps/web/app/api/daily-bot-post/route.ts) quotes the
 * same authoritative, correctly-licensed text instead of anyone having to
 * hand-transcribe verse wording from memory.
 */
export async function fetchEsvVerse(reference: string): Promise<EsvVerseResult> {
  const apiKey = process.env.ESV_API_KEY;
  if (!apiKey) throw new Error("ESV lookup isn't configured");

  const url = new URL(ESV_API_URL);
  url.searchParams.set("q", reference);
  url.searchParams.set("include-headings", "false");
  url.searchParams.set("include-footnotes", "false");
  url.searchParams.set("include-verse-numbers", "false");
  url.searchParams.set("include-short-copyright", "false");
  url.searchParams.set("include-passage-references", "false");

  const res = await fetch(url, { headers: { Authorization: `Token ${apiKey}` } });
  if (!res.ok) throw new Error("ESV lookup failed");

  const data = (await res.json()) as { canonical?: string; passages?: string[] };
  const rawText = data.passages?.[0]?.trim();
  if (!rawText || !data.canonical) throw new Error(`Couldn't find "${reference}"`);

  // A Psalm's own superscription (e.g. "A Psalm of David.") comes back as
  // part of the passage text even with include-headings off — ESV's API
  // treats it as verse content (it's part of the original Hebrew numbering),
  // not a removable heading. It always appears as its own leading paragraph,
  // so drop everything before the last blank-line break.
  const text = rawText.includes("\n\n") ? rawText.split(/\n\n+/).pop()!.trim() : rawText;

  return { reference: data.canonical, text, translation: "esv" };
}
