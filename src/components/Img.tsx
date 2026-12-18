"use client";
import { useEffect, useRef, useState } from "react";
import { responsiveImg } from "@/lib/images";

type Props = Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet" | "sizes"> & {
  src: string;
  /** How wide the image is drawn, as a CSS `sizes` value: the browser downloads a matching width. */
  sizes: string;
};

/**
 * An <img> that downloads a resized copy of the picture (see lib/images.ts).
 * If the resized copy can't be loaded, it falls back to the original file.
 */
export function Img({ src, sizes, alt = "", decoding = "async", ...rest }: Props) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  const r = failed ? { src } : responsiveImg(src, sizes);

  // An error that happened before hydration is not replayed to onError: check once on mount.
  useEffect(() => {
    const el = ref.current;
    if (el && el.complete && el.naturalWidth === 0 && el.currentSrc) setFailed(true);
  }, []);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      {...rest}
      {...r}
      alt={alt}
      decoding={decoding}
      onError={(e) => {
        if (!failed && r.srcSet) setFailed(true);
        rest.onError?.(e);
      }}
    />
  );
}
