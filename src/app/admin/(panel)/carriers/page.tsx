"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/admin/api";
import { Button, Card, Input, Label, PageHeader, Select, Spinner, Toggle, useToast } from "@/components/admin/ui";
import { Steps, TestButton, useIntegrations, type Integrations } from "@/components/admin/integrations";
import { formatDate } from "@/lib/format";

type C = Integrations["carriers"];

export default function Carriers() {
  const { data, setData, save } = useIntegrations();
  const toast = useToast();
  const [syncing, setSyncing] = useState(false);
  const [wilayas, setWilayas] = useState<{ code: number; nameAr: string }[]>([]);
  useEffect(() => {
    api<{ items: { code: number; nameAr: string }[] }>("/admin/shipping/wilayas").then((r) => setWilayas(r.items)).catch(() => {});
  }, []);
  if (!data) return <Spinner />;
  const c = data.carriers;
  const set = <K extends keyof C>(k: K, v: Partial<C[K]>) => setData({ ...data, carriers: { ...c, [k]: { ...c[k], ...v } } });

  async function syncNow() {
    setSyncing(true);
    try {
      const r = await api<{ checked: number; updated: number; errors: string[] }>("/admin/shipments/sync", { method: "POST" });
      toast(`تم فحص ${r.checked} طرد، وتحديث ${r.updated}${r.errors.length ? ` (أخطاء: ${r.errors.join("، ")})` : ""}`, r.errors.length ? "err" : undefined);
      setData({ ...data!, lastTrackingSync: new Date().toISOString() });
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader title="شركات الشحن" subtitle="اربط حسابك لإرسال الطلبات المؤكدة مباشرة وتتبعها تلقائيا حتى التسليم" />

      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-extrabold">التتبع التلقائي</h2>
            <p className="text-sm text-slate-500">
              تتحدث حالة الطلبات المرسلة (قيد الانتقال، تم التوصيل، مسترجع) تلقائيا من شركة الشحن كل 15 دقيقة أثناء استعمال لوحة الطلبات، ومرة يوميا على الأقل.
            </p>
            <p className="mt-1 text-xs text-slate-400">آخر تحديث: {data.lastTrackingSync ? formatDate(data.lastTrackingSync) : "لم يتم بعد"}</p>
          </div>
          <Button variant="secondary" loading={syncing} onClick={syncNow}>تحديث الآن</Button>
        </div>
      </Card>

      <CarrierCard
        title="DHD Express"
        subtitle="منصة ECOTRACK"
        enabled={c.dhd.enabled}
        onToggle={(v) => set("dhd", { enabled: v })}
        steps={[
          <>ادخل إلى حسابك في <b dir="ltr">dhd.ecotrack.dz</b></>,
          <>من القائمة افتح <b>Paramètres ← API</b> وانسخ <b dir="ltr">API Token</b> كاملا</>,
          <>إذا لم تجد صفحة API، اطلب من DHD تفعيل الوصول إلى API لحسابك</>,
          <>الصقه هنا ثم اضغط حفظ واختبار الاتصال</>,
        ]}
        onSave={() => save("carriers", c)}
        target="dhd"
      >
        <Label label="API Token"><Input dir="ltr" value={c.dhd.token} onChange={(e) => set("dhd", { token: e.target.value })} placeholder="مثال: 3kTqX9..." /></Label>
        <Label label="عنوان المنصة" hint="اتركه dhd.ecotrack.dz إلا إذا كانت شركتك على منصة ECOTRACK أخرى"><Input dir="ltr" value={c.dhd.domain} onChange={(e) => set("dhd", { domain: e.target.value })} placeholder="dhd.ecotrack.dz" /></Label>
        <Toggle checked={c.dhd.autoValidate} onChange={(v) => set("dhd", { autoValidate: v })} label="تأكيد الطرد وطلب الاستلام تلقائيا عند الإرسال" />
      </CarrierCard>

      <CarrierCard
        title="ZR Express"
        subtitle="Procolis API"
        enabled={c.zr_express.enabled}
        onToggle={(v) => set("zr_express", { enabled: v })}
        steps={[
          <>ادخل إلى حسابك في <b dir="ltr">procolis.com</b> (لوحة ZR Express)</>,
          <>من الإعدادات ← <b>API</b> انسخ <b dir="ltr">Token</b> و <b dir="ltr">Key</b></>,
          <>الصقهما هنا، احفظ، ثم اضغط اختبار الاتصال</>,
        ]}
        onSave={() => save("carriers", c)}
        target="zr_express"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Label label="Token"><Input dir="ltr" value={c.zr_express.token} onChange={(e) => set("zr_express", { token: e.target.value })} /></Label>
          <Label label="Key"><Input dir="ltr" value={c.zr_express.key} onChange={(e) => set("zr_express", { key: e.target.value })} /></Label>
        </div>
      </CarrierCard>

      <CarrierCard
        title="Yalidine"
        subtitle="api.yalidine.app"
        enabled={c.yalidine.enabled}
        onToggle={(v) => set("yalidine", { enabled: v })}
        steps={[
          <>ادخل إلى حسابك في <b dir="ltr">yalidine.app</b></>,
          <>افتح <b>المطور ← API</b> وأنشئ مفتاحا، ثم انسخ <b dir="ltr">API ID</b> و <b dir="ltr">API Token</b></>,
          <>اختر ولاية الإرسال (مكان مستودعك)، احفظ، ثم اضغط اختبار الاتصال</>,
        ]}
        onSave={() => save("carriers", c)}
        target="yalidine"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Label label="API ID"><Input dir="ltr" value={c.yalidine.apiId} onChange={(e) => set("yalidine", { apiId: e.target.value })} /></Label>
          <Label label="API Token"><Input dir="ltr" value={c.yalidine.apiToken} onChange={(e) => set("yalidine", { apiToken: e.target.value })} /></Label>
          <Label label="ولاية الإرسال">
            <Select value={c.yalidine.fromWilaya} onChange={(e) => set("yalidine", { fromWilaya: Number(e.target.value) })}>
              {wilayas.map((w) => (
                <option key={w.code} value={w.code}>{w.code} - {w.nameAr}</option>
              ))}
            </Select>
          </Label>
        </div>
      </CarrierCard>

      <p className="text-xs text-slate-400">
        عند إرسال طلب مؤكد إلى شركة مربوطة، يتم إنشاء الطرد في حسابها وحفظ رقم التتبع تلقائيا. يمكنك دائما إدخال رقم تتبع يدويا بدلا من ذلك.
      </p>
    </div>
  );
}

function CarrierCard({
  title,
  subtitle,
  enabled,
  onToggle,
  steps,
  onSave,
  target,
  children,
}: {
  title: string;
  subtitle: string;
  enabled: boolean;
  onToggle: (v: boolean) => void;
  steps: React.ReactNode[];
  onSave: () => Promise<unknown>;
  target: "dhd" | "zr_express" | "yalidine";
  children: React.ReactNode;
}) {
  const [saving, setSaving] = useState(false);
  return (
    <Card className="p-4 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">{title}</h2>
          <p className="text-xs text-slate-400" dir="ltr">{subtitle}</p>
        </div>
        <Toggle checked={enabled} onChange={onToggle} label={enabled ? "مفعل" : "غير مفعل"} />
      </div>
      <Steps items={steps} />
      {children}
      <div className="flex flex-wrap gap-2">
        <Button loading={saving} onClick={async () => { setSaving(true); await onSave(); setSaving(false); }}>حفظ</Button>
        <TestButton target={target} label="حفظ واختبار الاتصال" before={onSave} />
      </div>
    </Card>
  );
}
