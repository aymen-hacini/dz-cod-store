"use client";
import { useState } from "react";
import { api } from "./api";
import { Button, Input, Label, useToast } from "./ui";

export type PixelValue = { metaPixelId?: string; metaToken?: string; metaTestCode?: string; tiktokPixelId?: string; tiktokToken?: string; tiktokTestCode?: string };

/**
 * Meta + TikTok pixel fields. Used store-wide (Pixels page) and per product / landing page.
 * The access tokens turn on server-side events (Conversions API / Events API).
 */
export function PixelFields({ value, onChange, fallbackNote }: { value: PixelValue; onChange: (v: PixelValue) => void; fallbackNote?: string }) {
  const set = (v: Partial<PixelValue>) => onChange({ ...value, ...v });
  return (
    <div className="space-y-4">
      {fallbackNote && <p className="rounded-lg bg-brand-soft/60 p-3 text-xs text-slate-600">{fallbackNote}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Label label="Meta (Facebook) Pixel ID" hint="Events Manager ← مصادر البيانات. رقم من 15 أو 16 خانة.">
          <Input dir="ltr" inputMode="numeric" value={value.metaPixelId ?? ""} onChange={(e) => set({ metaPixelId: e.target.value.replace(/\D/g, "") })} placeholder="123456789012345" />
        </Label>
        <Label label="Meta Conversions API Token" hint="Events Manager ← الإعدادات ← Conversions API ← Generate access token">
          <Input dir="ltr" value={value.metaToken ?? ""} onChange={(e) => set({ metaToken: e.target.value.trim() })} placeholder="EAAG..." />
        </Label>
        <Label label="TikTok Pixel ID" hint="TikTok Ads Manager ← Assets ← Events ← Web events">
          <Input dir="ltr" value={value.tiktokPixelId ?? ""} onChange={(e) => set({ tiktokPixelId: e.target.value.trim().toUpperCase() })} placeholder="C1A2B3C4D5E6F7G8H9I0" />
        </Label>
        <Label label="TikTok Events API Token" hint="إعدادات البكسل ← Events API ← Generate Access Token">
          <Input dir="ltr" value={value.tiktokToken ?? ""} onChange={(e) => set({ tiktokToken: e.target.value.trim() })} placeholder="a1b2c3..." />
        </Label>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-xs font-bold text-slate-500">رموز الاختبار (اختياري)</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Label label="Meta Test Event Code" hint="من تبويب Test events. احذفه بعد الاختبار.">
            <Input dir="ltr" value={value.metaTestCode ?? ""} onChange={(e) => set({ metaTestCode: e.target.value.trim() })} placeholder="TEST12345" />
          </Label>
          <Label label="TikTok Test Event Code" hint="من تبويب Test events. احذفه بعد الاختبار.">
            <Input dir="ltr" value={value.tiktokTestCode ?? ""} onChange={(e) => set({ tiktokTestCode: e.target.value.trim() })} placeholder="TEST12345" />
          </Label>
        </div>
      </details>
    </div>
  );
}

/** Saves first (if given), then sends a server-side test event and shows what Meta / TikTok answered. */
export function PixelTestButton({ productId, landingPageId, before }: { productId?: number; landingPageId?: number; before?: () => Promise<unknown> }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  return (
    <div className="space-y-2">
      <Button
        variant="secondary"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          try {
            if (before && (await before()) === false) return;
            const r = await api<{ messages: string[] }>("/admin/pixels/test", { method: "POST", json: { productId, landingPageId } });
            setLines(r.messages);
          } catch (e) {
            toast(e instanceof Error ? e.message : "خطأ", "err");
          } finally {
            setBusy(false);
          }
        }}
      >
        حفظ وإرسال حدث تجريبي من الخادم
      </Button>
      {lines.length > 0 && <ul className="space-y-1 text-xs text-slate-600">{lines.map((l) => <li key={l}>{l}</li>)}</ul>}
    </div>
  );
}
