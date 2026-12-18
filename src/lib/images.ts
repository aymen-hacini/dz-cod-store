import { getImageProps } from "next/image";

/**
 * Responsive, resized images for every uploaded picture.
 *
 * Uploads are stored untouched at full resolution (often 200-500 KB WebP). Phones don't need that:
 * the image goes through the Next.js image optimizer (/_next/image), which resizes it to the
 * screen width, recompresses it and caches the result on the CDN. The original stays as it is,
 * so new and old landing pages get this without any extra step.
 *
 * Only hosts listed in next.config.ts (Supabase Storage, the S3 public URL) and local /uploads
 * paths are optimized; any other URL is served as it is, so it never breaks.
 */

const HOSTS = (process.env.NEXT_PUBLIC_IMAGE_HOSTS ?? "").split(",").filter(Boolean);

function hostAllowed(host: string) {
  return HOSTS.some((h) => (h.startsWith("*.") ? host.endsWith(h.slice(1)) : host === h));
}

export function canOptimize(src: string) {
  if (src.startsWith("/") && !src.startsWith("//")) return !src.includes("?") && !/\.svg$/i.test(src);
  try {
    const u = new URL(src);
    return u.protocol === "https:" && hostAllowed(u.hostname) && !/\.svg$/i.test(u.pathname);
  } catch {
    return false;
  }
}

/** Common `sizes` values, matching the layouts that use them. */
export const SIZES = {
  /** Full-width column capped at max-w-xl (576px): landing posters, product content images. */
  column: "(min-width: 576px) 576px, 100vw",
} as const;

export type ResponsiveImg = { src: string; srcSet?: string; sizes?: string };

/**
 * `src` / `srcSet` / `sizes` for an <img>. The browser picks the smallest width that is sharp on
 * its screen (e.g. 828px for a 414px phone at 2x) instead of downloading the full original.
 */
export function responsiveImg(src: string, sizes: string): ResponsiveImg {
  if (!canOptimize(src)) return { src };
  // width/height only feed getImageProps; the <img> keeps its natural aspect ratio from CSS.
  const { props } = getImageProps({ src, alt: "", width: 1080, height: 1080, sizes });
  return { src: props.src, srcSet: props.srcSet, sizes: props.sizes };
}
