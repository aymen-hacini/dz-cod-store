"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/admin/api";
import { Button, Card, Input, Label, PageHeader, Spinner, Toggle, useToast } from "@/components/admin/ui";
import { Steps, TestButton, useIntegrations } from "@/components/admin/integrations";

export default function Sheets() {
  const { data, setData, save } = useIntegrations();
  const toast = useToast();
  const [script, setScript] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    api<{ script: string }>("/admin/integrations/sheets-script").then((r) => setScript(r.script)).catch(() => {});
  }, []);
  if (!data) return <Spinner />;
  const s = data.sheets;
  const set = (v: Partial<typeof s>) => setData({ ...data, sheets: { ...s, ...v } });

  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader title="Google Sheets" subtitle="كل طلب جديد يضاف تلقائيا كسطر في جدولك، ويتحدث نفس السطر عند تغير حالة الطلب" />
      <Card className="p-4 space-y-4">
        <h2 className="font-extrabold">طريقة الربط (مرة واحدة)</h2>
        <Steps
          items={[
            <>أنشئ جدول Google Sheets جديد (أو افتح جدولا موجودا).</>,
            <>من القائمة اختر <b>Extensions ← Apps Script</b> (الإضافات ← برمجة التطبيقات).</>,
            <>احذف الكود الموجود والصق الكود أدناه، ثم اضغط حفظ.</>,
            <>اضغط <b>Deploy ← New deployment</b>، اختر النوع <b>Web app</b>، واجعل <b>Who has access</b> = <b>Anyone</b>، ثم Deploy ووافق على الأذونات.</>,
            <>انسخ رابط <b dir="ltr">Web app URL</b> (ينتهي بـ <span dir="ltr">/exec</span>) والصقه هنا، فعّل الربط واحفظ، ثم اضغط اختبار.</>,
          ]}
        />
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold">الكود</span>
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                await navigator.clipboard.writeText(script);
                toast("تم نسخ الكود");
              }}
            >
              نسخ الكود
            </Button>
          </div>
          <pre dir="ltr" className="max-h-64 overflow-auto rounded-xl bg-ink p-4 text-left text-xs leading-relaxed text-slate-200">{script || "..."}</pre>
        </div>
      </Card>
      <Card className="p-4 space-y-4">
        <Toggle checked={s.enabled} onChange={(v) => set({ enabled: v })} label={s.enabled ? "الربط مفعل" : "الربط غير مفعل"} />
        <Label label="Web app URL">
          <Input dir="ltr" value={s.webhookUrl} onChange={(e) => set({ webhookUrl: e.target.value.trim() })} placeholder="https://script.google.com/macros/s/.../exec" />
        </Label>
        <div className="flex flex-wrap gap-2">
          <Button loading={saving} onClick={async () => { setSaving(true); await save("sheets", s); setSaving(false); }}>حفظ</Button>
          <TestButton target="sheets" />
        </div>
      </Card>
    </div>
  );
}
