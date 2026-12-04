"use client";
import { useRef, useState } from "react";
import { uploadFiles } from "./api";
import { useToast, cx } from "./ui";

/** Upload / paste-URL / reorder / remove a list of images. */
export function ImagesInput({ value, onChange, max, tall }: { value: string[]; onChange: (v: string[]) => void; max?: number; tall?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    try {
      const urls = await uploadFiles(files);
      onChange([...value, ...urls].slice(0, max ?? 50));
    } catch (e) {
      toast(e instanceof Error ? e.message : "فشل الرفع", "err");
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {value.map((src, i) => (
          <div key={src + i} className={cx("relative group rounded-xl overflow-hidden border border-stone-200 bg-stone-100", tall ? "w-20 h-32" : "size-24")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className="size-full object-cover" />
            {i === 0 && !tall && <span className="absolute top-1 right-1 rounded bg-black/70 px-1 text-[10px] text-white">رئيسية</span>}
            <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/60 opacity-0 group-hover:opacity-100 transition text-white text-xs">
              <button type="button" className="px-1.5 py-1" onClick={() => move(i, -1)} aria-label="قبل">→</button>
              <button type="button" className="px-1.5 py-1" onClick={() => onChange(value.filter((_, x) => x !== i))} aria-label="حذف">✕</button>
              <button type="button" className="px-1.5 py-1" onClick={() => move(i, 1)} aria-label="بعد">←</button>
            </div>
          </div>
        ))}
        {(!max || value.length < max) && (
          <button
            type="button"
            onClick={() => ref.current?.click()}
            className={cx("rounded-xl border-2 border-dashed border-stone-300 text-stone-500 text-xs font-bold grid place-items-center hover:border-stone-500", tall ? "w-20 h-32" : "size-24")}
          >
            {busy ? <span className="size-5 rounded-full border-2 border-stone-400 border-t-transparent animate-spin" /> : "+ رفع صور"}
          </button>
        )}
      </div>
      <input ref={ref} type="file" accept="image/*" multiple={max !== 1} hidden onChange={(e) => onFiles(e.target.files)} />
      <button
        type="button"
        className="mt-2 text-xs text-stone-500 underline"
        onClick={() => {
          const url = prompt("رابط الصورة");
          if (url) onChange([...value, url.trim()]);
        }}
      >
        أو أضف صورة برابط
      </button>
    </div>
  );
}
