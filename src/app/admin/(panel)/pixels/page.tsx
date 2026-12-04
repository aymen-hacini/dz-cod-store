"use client";
import { useState } from "react";
import { Button, Card, Input, Label, PageHeader, Spinner } from "@/components/admin/ui";
import { useIntegrations } from "@/components/admin/integrations";
import { PixelFields, PixelTestButton } from "@/components/admin/PixelFields";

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
        <h2 className="font-extrabold">البكسل العام للمتجر</h2>
        <PixelFields
          value={p}
          onChange={(v) => set(v as Partial<typeof p>)}
          fallbackNote="يعمل في الصفحة الرئيسية والتصنيفات وكل منتج ليس له بكسل خاص. لكل منتج أو صفحة هبوط بكسل خاص به من صفحة تعديل المنتج أو الصفحة."
        />
        <Label label="Google Analytics 4 (Measurement ID)" hint="Google Analytics ← المسؤول ← مصادر البيانات ← Web. يبدأ بـ G-">
          <Input dir="ltr" value={p.gaId} onChange={(e) => set({ gaId: e.target.value.trim().toUpperCase() })} placeholder="G-XXXXXXXXXX" />
        </Label>
        <div className="flex flex-wrap items-start gap-2">
          <Button loading={saving} onClick={async () => { setSaving(true); await save("pixels", p); setSaving(false); }}>حفظ</Button>
          <PixelTestButton before={() => save("pixels", p)} />
        </div>
      </Card>
      <Card className="p-4 space-y-2 text-sm text-slate-600">
        <h2 className="font-extrabold text-ink">الأحداث التي يتم إرسالها</h2>
        <ul className="list-disc space-y-1 pe-5">
          <li><b>PageView</b>: كل صفحة في المتجر وصفحات الهبوط.</li>
          <li><b>ViewContent</b>: عند فتح صفحة منتج أو صفحة هبوط.</li>
          <li><b>InitiateCheckout</b>: عندما يكتب الزبون رقم هاتف صحيح في الاستمارة.</li>
          <li><b>Purchase</b> (CompletePayment في تيك توك): عند تسجيل الطلب، مع المبلغ بالدينار ورقم الطلب.</li>
        </ul>
        <p>عند إضافة Access Token، تُرسل نفس الأحداث أيضا من الخادم (Conversions API و Events API) إلى بكسل المنتج نفسه، مع رقم هاتف الزبون مشفرا. يحسب فيسبوك وتيك توك الحدث مرة واحدة بفضل نفس رقم الحدث، ويصل حتى لو كان المتصفح يحجب البكسل. لا يُرسل Purchase من الخادم للطلبات ذات نسبة الخطر المرتفعة.</p>
        <p className="text-xs text-slate-400">لا تظهر هذه الأكواد في لوحة التحكم. تأكد من عملها بإضافة Meta Pixel Helper أو TikTok Pixel Helper في المتصفح.</p>
      </Card>
    </div>
  );
}
