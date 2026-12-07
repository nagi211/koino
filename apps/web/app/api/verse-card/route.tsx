import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";

export const runtime = "edge";

const WIDTH = 1080;
const HEIGHT = 1350;

/**
 * Renders a verse quote-card: a photo with the verse text composited
 * directly onto it, like any quote-image you'd see shared elsewhere —
 * not a plain photo with the verse only in the post's own caption.
 *
 * The photo rotates daily and its brightness/busyness is unpredictable, so
 * text readability can't depend on a soft gradient over the whole image —
 * a bright sky or a cluttered area (branches, etc.) behind the text would
 * wash it out. Instead the text sits on its own solid dark panel, which
 * guarantees the same contrast against white text no matter what photo is
 * behind it: at this panel's opacity, even a pure-white worst-case photo
 * still blends to a background dark enough for white text to read clearly
 * (comfortably above WCAG AA's 4.5:1 for normal text). The whole-image
 * gradient underneath is kept subtle and purely for mood, not relied on for
 * contrast.
 *
 * Everything the image needs is in the query string (text/reference/photo),
 * not fetched here, so the same URL renders the same image forever — that's
 * what lets a post's media_url stay fixed while the daily bot keeps minting
 * new URLs with new params each day (see api/daily-bot-post/route.ts).
 */
const OPEN_QUOTE = "“"; // “
const CLOSE_QUOTE = "”"; // ”

// ESV's own text already includes a quotation mark wherever a verse is
// direct speech (e.g. John 3:16 opens with “ but, since the quotation
// grammatically continues past the end of that one verse, never closes with
// one) — inconsistent per verse and sometimes only on one side. Adding our
// own wrapper unconditionally either double-quotes the side ESV already
// quoted, or leaves a narration verse (which has neither) with no quotes at
// all. Only add whichever side is actually missing, so every card ends up
// with exactly one opening and one closing mark either way.
function quoted(text: string): string {
  const withOpen = text.startsWith(OPEN_QUOTE) ? text : OPEN_QUOTE + text;
  return withOpen.endsWith(CLOSE_QUOTE) ? withOpen : withOpen + CLOSE_QUOTE;
}

export async function GET(request: NextRequest) {
  const text = quoted(request.nextUrl.searchParams.get("text") ?? "");
  const reference = request.nextUrl.searchParams.get("reference") ?? "";
  const photo = request.nextUrl.searchParams.get("photo") ?? "";

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          position: "relative",
          backgroundImage: `url(${photo})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            background: "linear-gradient(180deg, rgba(15,15,12,0.15) 0%, rgba(15,15,12,0.35) 100%)",
          }}
        />
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            flex: 1,
            padding: "0 64px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              backgroundColor: "rgba(12,12,10,0.8)",
              borderRadius: 28,
              padding: "48px 56px",
              textAlign: "center",
              // Without this, a long verse's panel (and the text inside it)
              // just keeps growing to fit its longest wrapped line, which for
              // a long enough verse overflows past the canvas's own edges on
              // both sides instead of wrapping narrower.
              maxWidth: WIDTH - 128,
            }}
          >
            <div style={{ display: "flex", color: "white", fontSize: 46, fontWeight: 600, lineHeight: 1.4 }}>{text}</div>
            <div style={{ display: "flex", color: "rgba(255,255,255,0.8)", fontSize: 28, marginTop: 24 }}>
              — {reference} (ESV)
            </div>
          </div>
        </div>
      </div>
    ),
    {
      width: WIDTH,
      height: HEIGHT,
      headers: { "Cache-Control": "public, max-age=31536000, immutable" },
    }
  );
}
