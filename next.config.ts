import type { NextConfig } from "next";

const hostOf = (u?: string) => {
  try {
    return u ? new URL(u).hostname : null;
  } catch {
    return null;
  }
};

/**
 * Image hosts the optimizer may resize (see src/lib/images.ts). Only our own storage, so nobody
 * can use /_next/image to resize arbitrary pictures on our bill.
 */
const imageHosts = [
  ...new Set(
    ["*.supabase.co", hostOf(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL), hostOf(process.env.S3_PUBLIC_URL)].filter(
      (h): h is string => !!h,
    ),
  ),
];

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_IMAGE_HOSTS: imageHosts.join(",") },
  images: {
    remotePatterns: imageHosts.map((hostname) => ({ hostname })),
    // Upload names are random and never reused, so a resized copy can stay cached for a month.
    minimumCacheTTL: 2678400,
    // Landing pages are at most 576px wide: 1200px covers a 3x phone; no 2048/3840 copies.
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    qualities: [75],
    formats: ["image/webp"],
  },
  serverExternalPackages: ["postgres"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
