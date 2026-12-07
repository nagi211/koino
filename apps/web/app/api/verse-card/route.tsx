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
 * Everything the image needs is in the query string (text/reference/photo),
 * not fetched here, so the same URL renders the same image forever — that's
 * what lets a post's media_url stay fixed while the daily bot keeps minting
 * new URLs with new params each day (see api/daily-bot-post/route.ts).
 */
export async function GET(request: NextRequest) {
  const text = request.nextUrl.searchParams.get("text") ?? "";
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
            background: "linear-gradient(180deg, rgba(20,20,15,0.4) 0%, rgba(20,20,15,0.65) 100%)",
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
            padding: "0 90px",
            textAlign: "center",
          }}
        >
          <div style={{ display: "flex", color: "white", fontSize: 52, fontWeight: 600, lineHeight: 1.35 }}>
            &ldquo;{text}&rdquo;
          </div>
          <div style={{ display: "flex", color: "rgba(255,255,255,0.85)", fontSize: 30, marginTop: 28 }}>
            — {reference} (ESV)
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
