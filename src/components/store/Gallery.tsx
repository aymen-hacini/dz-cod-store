"use client";
import { useState } from "react";
import { Img } from "@/components/Img";

export function Gallery({ images, alt }: { images: string[]; alt: string }) {
  const [i, setI] = useState(0);
  if (!images.length) return <div className="aspect-square rounded-3xl bg-slate-100" />;
  return (
    <div>
      <Img src={images[i]} alt={alt} sizes="(min-width: 1152px) 544px, (min-width: 1024px) 50vw, 100vw" fetchPriority="high" className="aspect-square w-full rounded-[28px] bg-slate-100 object-cover" />
      {images.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar">
          {images.map((src, idx) => (
            <button
              key={src + idx}
              onClick={() => setI(idx)}
              className={`shrink-0 size-16 rounded-xl overflow-hidden border-2 ${idx === i ? "border-brand" : "border-transparent opacity-70 hover:opacity-100"}`}
            >
              <Img src={src} sizes="64px" loading="lazy" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
