import { NextResponse, type NextRequest } from "next/server";
import { fetchEsvVerse } from "@/lib/esv-verse";

/**
 * Server-side proxy for the ESV API — the key must never reach the browser,
 * so verse lookups for this translation go through here instead of being
 * fetched client-side the way the public-domain translations are.
 */
export async function GET(request: NextRequest) {
  const reference = request.nextUrl.searchParams.get("reference")?.trim();
  if (!reference) {
    return NextResponse.json({ error: "Missing reference" }, { status: 400 });
  }

  try {
    const verse = await fetchEsvVerse(reference);
    return NextResponse.json(verse);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Something went wrong looking that up — try again.";
    if (message === "ESV lookup isn't configured") return NextResponse.json({ error: message }, { status: 500 });
    if (message.startsWith("Couldn't find")) {
      return NextResponse.json({ error: `${message} — check the reference and try again.` }, { status: 404 });
    }
    return NextResponse.json({ error: "Something went wrong looking that up — try again." }, { status: 502 });
  }
}
