"use client";
import { Img } from "@/components/Img";
import { responsiveImg } from "@/lib/images";
import { useEffect, useRef, useState } from "react";

/** Phone banner: a resized copy too (the <source> has no fallback of its own, so only when it can be optimized). */
const mobileSource = (src: string) => {
  const r = responsiveImg(src, "100vw");
  return { srcSet: r.srcSet ?? r.src, sizes: r.sizes };
};

type Banner = { id: number; title: string | null; image: string; mobileImage: string | null; link: string | null };

export function BannerSlider({ banners }: { banners: Banner[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);

  useEffect(() => {
    if (banners.length < 2) return;
    const id = setInterval(() => setI((x) => (x + 1) % banners.length), 5000);
    return () => clearInterval(id);
  }, [banners.length]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // RTL: scrollLeft is negative going "forward"
    el.scrollTo({ left: -i * el.clientWidth, behavior: "smooth" });
  }, [i]);

  if (!banners.length) return null;
  return (
    <div className="relative">
      <div
        ref={ref}
        className="flex snap-x snap-mandatory overflow-x-auto rounded-[28px] no-scrollbar"
        onScroll={(e) => {
          const el = e.currentTarget;
          const idx = Math.round(Math.abs(el.scrollLeft) / el.clientWidth);
          if (idx !== i) setI(idx);
        }}
      >
        {banners.map((b, idx) => {
          const img = (
            <picture>
              {b.mobileImage && <source media="(max-width: 640px)" {...mobileSource(b.mobileImage)} />}
              <Img src={b.image} alt={b.title ?? ""} sizes="(min-width: 1152px) 1120px, 100vw" loading={idx === 0 ? "eager" : "lazy"} className="w-full h-[52vw] max-h-[460px] object-cover" />
            </picture>
          );
          return (
            <div key={b.id} className="snap-center shrink-0 w-full">
              {b.link ? <a href={b.link}>{img}</a> : img}
            </div>
          );
        })}
      </div>
      {banners.length > 1 && (
        <div className="absolute bottom-3 inset-x-0 flex justify-center gap-1.5">
          {banners.map((b, idx) => (
            <button
              key={b.id}
              aria-label={`بانر ${idx + 1}`}
              onClick={() => setI(idx)}
              className={`h-2 rounded-full transition-all ${idx === i ? "w-6 bg-white" : "w-2 bg-white/60"}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
