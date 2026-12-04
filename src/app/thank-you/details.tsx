"use client";
import { useSyncExternalStore } from "react";
import { dzd } from "@/lib/format";

type Last = { id: number; total: number; product: string; qty: number };

const read = () => (typeof window === "undefined" ? null : sessionStorage.getItem("last_order"));

export function ThankYouDetails() {
  const raw = useSyncExternalStore(() => () => {}, read, () => null);
  if (!raw) return null;
  const o = JSON.parse(raw) as Last;
  return (
    <div className="mt-5 space-y-1.5 rounded-2xl border border-dashed border-brand/30 bg-brand-soft/60 p-4 text-right text-sm">
      <div className="flex justify-between"><span>رقم الطلب</span><span className="num font-bold">#{o.id}</span></div>
      <div className="flex justify-between"><span>المنتج</span><span className="font-bold">{o.product} × {o.qty}</span></div>
      <div className="flex justify-between"><span>المجموع</span><span className="font-bold">{dzd(o.total)}</span></div>
    </div>
  );
}
