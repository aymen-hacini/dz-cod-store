"use client";
import { useEffect, useRef, useState } from "react";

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
        className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar rounded-3xl"
        onScroll={(e) => {
          const el = e.currentTarget;
          const idx = Math.round(Math.abs(el.scrollLeft) / el.clientWidth);
          if (idx !== i) setI(idx);
        }}
      >
        {banners.map((b) => {
          const img = (
            <picture>
              {b.mobileImage && <source media="(max-width: 640px)" srcSet={b.mobileImage} />}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={b.image} alt={b.title ?? ""} className="w-full h-[52vw] max-h-[460px] object-cover" />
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
