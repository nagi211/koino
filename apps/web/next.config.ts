import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@koino/core"],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "*.supabase.co" },
      // The daily bot post's photo pool (apps/web/app/api/daily-bot-post/route.ts).
      { protocol: "https", hostname: "picsum.photos" },
      // The verse-card image itself (api/verse-card/route.tsx) — has to be an
      // absolute, allow-listed URL rather than a root-relative one, since
      // Next's local-image path rejects any src with a query string.
      { protocol: "https", hostname: "koino-web.vercel.app" },
    ],
  },
};

export default nextConfig;
