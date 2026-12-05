"use client";
import type { Offer } from "@/db/schema";
import { cx } from "./ui";

/**
 * Two switch chips under an offer row: "best offer" sticker and free stop desk delivery.
 * Only one offer can carry the best offer sticker, so turning it on clears the others.
 */
export function OfferFlags({ offers, i, onChange }: { offers: Offer[]; i: number; onChange: (next: Offer[]) => void }) {
  const o = offers[i];
  const set = (patch: Partial<Offer>) =>
    onChange(offers.map((x, j) => (j === i ? { ...x, ...patch } : patch.best ? { ...x, best: false } : x)));
  const chip = (on: boolean, label: string, hint: string, toggle: () => void, tone: string) => (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      title={hint}
      onClick={toggle}
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition",
        on ? tone : "border-slate-200 bg-white text-slate-500 hover:border-slate-300",
      )}
    >
      <span className={cx("relative h-3.5 w-6 rounded-full transition-colors", on ? "bg-current" : "bg-slate-200")}>
        <span className={cx("absolute top-0.5 size-2.5 rounded-full bg-white shadow transition-all", on ? "right-0.5" : "right-3")} />
      </span>
      {label}
    </button>
  );
  return (
    <div className="col-span-full -mt-1 flex flex-wrap gap-2">
      {chip(!!o.best, "ملصق أفضل عرض", "يظهر ملصق متحرك «أفضل عرض» على هذا العرض", () => set({ best: !o.best }), "border-amber-300 bg-amber-50 text-amber-700")}
      {chip(!!o.freeDesk, "توصيل مجاني للمكتب", "التوصيل إلى مكتب الشحن مجاني مع هذا العرض", () => set({ freeDesk: !o.freeDesk }), "border-emerald-300 bg-emerald-50 text-emerald-700")}
    </div>
  );
}
