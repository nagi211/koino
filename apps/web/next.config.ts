import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@koino/core"],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "*.supabase.co" },
      // The daily bot post's photo pool (apps/web/app/api/daily-bot-post/route.ts).
      { protocol: "https", hostname: "picsum.photos" },
    ],
  },
};

export default nextConfig;
