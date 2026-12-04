"use client";
import { useEffect, useState } from "react";
import { api } from "./api";
import { Button, useToast } from "./ui";

export type Integrations = {
  carriers: {
    dhd: { enabled: boolean; token: string; autoValidate: boolean };
    zr_express: { enabled: boolean; token: string; key: string };
    yalidine: { enabled: boolean; apiId: string; apiToken: string; fromWilaya: number };
  };
  pixels: { metaPixelId: string; tiktokPixelId: string; gaId: string };
  sheets: { enabled: boolean; webhookUrl: string };
  telegram: { enabled: boolean; botToken: string; chatId: string };
  lastTrackingSync: string | null;
};

/** Load and save the admin integration settings (secrets come back masked). */
export function useIntegrations() {
  const toast = useToast();
  const [data, setData] = useState<Integrations | null>(null);
  useEffect(() => {
    api<Integrations>("/admin/integrations").then(setData).catch((e) => toast(e.message, "err"));
  }, [toast]);

  async function save<K extends keyof Integrations>(section: K, value: Integrations[K], msg = "تم الحفظ") {
    try {
      const next = await api<Integrations>("/admin/integrations", { method: "PATCH", json: { [section]: value } });
      setData(next);
      toast(msg);
      return true;
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
      return false;
    }
  }
  return { data, setData, save };
}

export function TestButton({ target, label = "اختبار الاتصال" }: { target: "dhd" | "zr_express" | "yalidine" | "telegram" | "sheets"; label?: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await api("/admin/integrations/test", { method: "POST", json: { target } });
          toast("الاتصال يعمل ✓");
        } catch (e) {
          toast(e instanceof Error ? e.message : "فشل الاتصال", "err");
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? "جار الاختبار..." : label}
    </Button>
  );
}

export function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className="space-y-2 text-sm text-slate-600">
      {items.map((it, i) => (
        <li key={i} className="flex gap-3">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand">{i + 1}</span>
          <span className="pt-0.5 leading-relaxed">{it}</span>
        </li>
      ))}
    </ol>
  );
}
