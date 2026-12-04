"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/components/admin/api";
import { Button, Card, Empty, Input, Label, PageHeader, Select, Spinner, Toggle, useToast } from "@/components/admin/ui";
import { useIntegrations } from "@/components/admin/integrations";
import { formatDate } from "@/lib/format";

type Entry = { id: number; kind: "phone" | "ip"; value: string; reason: string | null; orderId: number | null; hits: number; createdAt: string };

export default function Protection() {
  const toast = useToast();
  const { data, setData, save } = useIntegrations();
  const [items, setItems] = useState<Entry[] | null>(null);
  const [filter, setFilter] = useState<"" | "phone" | "ip">("");
  const [q, setQ] = useState("");
  const [form, setForm] = useState<{ kind: "phone" | "ip"; value: string; reason: string }>({ kind: "phone", value: "", reason: "" });
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    const p = new URLSearchParams({ limit: "200" });
    if (filter) p.set("kind", filter);
    if (q.trim()) p.set("q", q.trim());
    return api<{ items: Entry[] }>(`/admin/blacklist?${p}`).then((r) => setItems(r.items));
  }, [filter, q]);
  useEffect(() => {
    load().catch((e) => toast(e.message, "err"));
  }, [load, toast]);

  async function add() {
    if (!form.value.trim()) return;
    try {
      await api("/admin/blacklist", { method: "POST", json: { kind: form.kind, value: form.value, reason: form.reason || null } });
      toast("تمت الإضافة");
      setForm({ ...form, value: "", reason: "" });
      load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
    }
  }

  const f = data?.fraud;
  const setF = (v: Partial<NonNullable<typeof f>>) => data && setData({ ...data, fraud: { ...data.fraud, ...v } });

  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader title="الحماية من الطلبات المزيفة" subtitle="قائمة الأرقام وعناوين IP المحظورة، وحدود الطلبات اليومية، ونسبة الخطر لكل طلب" />

      <Card className="p-4 space-y-4">
        <h2 className="font-extrabold">القواعد</h2>
        {!f ? <Spinner /> : (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Label label="أقصى عدد طلبات لنفس الرقم في 24 ساعة" hint="0 = بدون حد">
                <Input type="number" min={0} value={f.maxOrdersPerPhonePerDay} onChange={(e) => setF({ maxOrdersPerPhonePerDay: Number(e.target.value) })} />
              </Label>
              <Label label="أقصى عدد طلبات من نفس IP في 24 ساعة" hint="0 = بدون حد">
                <Input type="number" min={0} value={f.maxOrdersPerIpPerDay} onChange={(e) => setF({ maxOrdersPerIpPerDay: Number(e.target.value) })} />
              </Label>
              <Label label="رفض الطلب عند نسبة خطر" hint="0 = لا ترفض، فقط علّم الطلب">
                <Select value={f.blockScore} onChange={(e) => setF({ blockScore: Number(e.target.value) })}>
                  <option value={0}>لا ترفض أبدا</option>
                  <option value={90}>90% فما فوق</option>
                  <option value={80}>80% فما فوق</option>
                  <option value={70}>70% فما فوق</option>
                </Select>
              </Label>
            </div>
            <Toggle checked={f.autoBlacklistSpam} onChange={(v) => setF({ autoBlacklistSpam: v })} label="عند وضع طلب في «مزيف»، احظر رقمه تلقائيا" />
            <Label label="الرسالة التي تظهر للزبون المرفوض">
              <Input value={f.blockedMessage} onChange={(e) => setF({ blockedMessage: e.target.value })} />
            </Label>
            <p className="text-xs text-slate-500">
              نسبة الخطر تُحسب عند كل طلب: طلبات مسترجعة أو مزيفة سابقا بنفس الرقم، عدة أرقام من نفس الجهاز، اسم أو رقم غير طبيعي، متصفح آلي، أو ملء الاستمارة في أقل من 4 ثوان. الزبون الذي استلم طلبات سابقة تنقص نسبته. تظهر النسبة في قائمة الطلبات وفي تفاصيل الطلب.
            </p>
            <Button loading={saving} onClick={async () => { setSaving(true); await save("fraud", f); setSaving(false); }}>حفظ القواعد</Button>
          </>
        )}
      </Card>

      <Card className="p-4 space-y-3">
        <h2 className="font-extrabold">إضافة إلى القائمة السوداء</h2>
        <div className="grid gap-2 sm:grid-cols-[130px_1fr_1fr_auto]">
          <Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as "phone" | "ip" })}>
            <option value="phone">رقم هاتف</option>
            <option value="ip">عنوان IP</option>
          </Select>
          <Input dir="ltr" placeholder={form.kind === "phone" ? "0555123456" : "105.235.1.20"} value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
          <Input placeholder="السبب (اختياري)" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          <Button onClick={add}>حظر</Button>
        </div>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
          <Select className="w-36" value={filter} onChange={(e) => setFilter(e.target.value as "" | "phone" | "ip")}>
            <option value="">الكل</option>
            <option value="phone">الأرقام</option>
            <option value="ip">عناوين IP</option>
          </Select>
          <Input className="max-w-60" placeholder="بحث" dir="ltr" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {!items ? <Spinner /> : items.length === 0 ? <Empty>القائمة فارغة. احظر رقما من تفاصيل أي طلب، أو أضفه من الأعلى.</Empty> : (
          <div className="divide-y divide-slate-100">
            {items.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                <span className="w-16 text-xs font-bold text-slate-500">{r.kind === "phone" ? "هاتف" : "IP"}</span>
                <span dir="ltr" className="num font-bold">{r.value}</span>
                <span className="flex-1 min-w-40 text-xs text-slate-500">{r.reason}</span>
                <span className="text-xs text-slate-400">محاولات محجوبة: <span className="num">{r.hits}</span></span>
                <span className="text-xs text-slate-400">{formatDate(r.createdAt)}</span>
                <Button size="sm" variant="ghost" onClick={async () => { await api(`/admin/blacklist/${r.id}`, { method: "DELETE" }); load(); }}>رفع الحظر</Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
