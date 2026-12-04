"use client";
import { useState } from "react";
import { Button, Card, Input, Label, PageHeader, Spinner } from "@/components/admin/ui";
import { useIntegrations } from "@/components/admin/integrations";

export default function Pixels() {
  const { data, setData, save } = useIntegrations();
  const [saving, setSaving] = useState(false);
  if (!data) return <Spinner />;
  const p = data.pixels;
  const set = (v: Partial<typeof p>) => setData({ ...data, pixels: { ...p, ...v } });

  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader title="البكسل والتحليلات" subtitle="تتبع زوار متجرك ونتائج إعلاناتك على فيسبوك وتيك توك وGoogle" />
      <Card className="p-4 space-y-4">
        <Label label="Meta (Facebook) Pixel ID" hint="Events Manager ← مصادر البيانات ← اختر البكسل. رقم من 15 أو 16 خانة.">
          <Input dir="ltr" inputMode="numeric" value={p.metaPixelId} onChange={(e) => set({ metaPixelId: e.target.value.trim() })} placeholder="123456789012345" />
        </Label>
        <Label label="TikTok Pixel ID" hint="TikTok Ads Manager ← Assets ← Events ← Web events. يبدأ عادة بحروف كبيرة.">
          <Input dir="ltr" value={p.tiktokPixelId} onChange={(e) => set({ tiktokPixelId: e.target.value.trim() })} placeholder="C1A2B3C4D5E6F7G8H9I0" />
        </Label>
        <Label label="Google Analytics 4 (Measurement ID)" hint="Google Analytics ← المسؤول ← مصادر البيانات ← Web. يبدأ بـ G-">
          <Input dir="ltr" value={p.gaId} onChange={(e) => set({ gaId: e.target.value.trim().toUpperCase() })} placeholder="G-XXXXXXXXXX" />
        </Label>
        <Button loading={saving} onClick={async () => { setSaving(true); await save("pixels", p); setSaving(false); }}>حفظ</Button>
      </Card>
      <Card className="p-4 space-y-2 text-sm text-slate-600">
        <h2 className="font-extrabold text-ink">الأحداث التي يتم إرسالها</h2>
        <ul className="list-disc space-y-1 pe-5">
          <li><b>PageView</b>: كل صفحة في المتجر وصفحات الهبوط.</li>
          <li><b>ViewContent</b>: عند فتح صفحة منتج أو صفحة هبوط.</li>
          <li><b>InitiateCheckout</b>: عندما يكتب الزبون رقم هاتف صحيح في الاستمارة.</li>
          <li><b>Purchase</b> (CompletePayment في تيك توك): عند تأكيد الطلب، مع المبلغ بالدينار ورقم الطلب.</li>
        </ul>
        <p className="text-xs text-slate-400">لا تظهر هذه الأكواد في لوحة التحكم. تأكد من عملها بإضافة Meta Pixel Helper أو TikTok Pixel Helper في المتصفح.</p>
      </Card>
    </div>
  );
}
