"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/admin/api";
import { Button, Card, Input, Label, PageHeader, Spinner, Textarea, Toggle, useToast } from "@/components/admin/ui";
import { ImagesInput } from "@/components/admin/ImagesInput";
import { formatDate } from "@/lib/format";

type S = {
  storeName: string; tagline: string | null; logo: string | null; phone: string | null; whatsapp: string | null; facebook: string | null; instagram: string | null; tiktok: string | null;
  primaryColor: string; announcement: string | null; thankYouMessage: string; askCommune: boolean; allowDesk: boolean;
};
type Tok = { id: number; name: string; lastUsedAt: string | null; createdAt: string };

export default function Settings() {
  const toast = useToast();
  const [s, setS] = useState<S | null>(null);
  const [tokens, setTokens] = useState<Tok[]>([]);
  const [newTok, setNewTok] = useState<string | null>(null);
  const [tokName, setTokName] = useState("");
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "" });

  const loadTokens = () => api<{ items: Tok[] }>("/admin/api-tokens").then((r) => setTokens(r.items));
  useEffect(() => {
    api<S>("/admin/settings").then(setS);
    loadTokens();
  }, []);

  if (!s) return <Spinner />;
  const set = <K extends keyof S>(k: K, v: S[K]) => setS({ ...s, [k]: v });

  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader title="الإعدادات" />
      <Card className="p-4 space-y-3">
        <h2 className="font-extrabold">المتجر</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <Label label="اسم المتجر"><Input value={s.storeName} onChange={(e) => set("storeName", e.target.value)} /></Label>
          <Label label="شعار نصي قصير"><Input value={s.tagline ?? ""} onChange={(e) => set("tagline", e.target.value)} /></Label>
          <Label label="رقم الهاتف"><Input dir="ltr" value={s.phone ?? ""} onChange={(e) => set("phone", e.target.value)} /></Label>
          <Label label="واتساب"><Input dir="ltr" value={s.whatsapp ?? ""} onChange={(e) => set("whatsapp", e.target.value)} /></Label>
          <Label label="فيسبوك"><Input dir="ltr" value={s.facebook ?? ""} onChange={(e) => set("facebook", e.target.value)} /></Label>
          <Label label="إنستغرام"><Input dir="ltr" value={s.instagram ?? ""} onChange={(e) => set("instagram", e.target.value)} /></Label>
          <Label label="تيك توك"><Input dir="ltr" value={s.tiktok ?? ""} onChange={(e) => set("tiktok", e.target.value)} /></Label>
          <Label label="اللون الرئيسي (زر الطلب)">
            <div className="flex gap-2"><input type="color" value={s.primaryColor} onChange={(e) => set("primaryColor", e.target.value)} className="h-10 w-14 rounded border" /><Input dir="ltr" value={s.primaryColor} onChange={(e) => set("primaryColor", e.target.value)} /></div>
          </Label>
        </div>
        <Label label="شريط الإعلان أعلى المتجر"><Input value={s.announcement ?? ""} onChange={(e) => set("announcement", e.target.value)} placeholder="مثال: التوصيل متوفر لـ 58 ولاية" /></Label>
        <Label label="رسالة صفحة الشكر"><Textarea value={s.thankYouMessage} onChange={(e) => set("thankYouMessage", e.target.value)} /></Label>
        <Label label="الشعار (صورة)"><ImagesInput max={1} value={s.logo ? [s.logo] : []} onChange={(v) => set("logo", v[0] ?? null)} /></Label>
        <div className="flex flex-wrap gap-6">
          <Toggle checked={s.askCommune} onChange={(v) => set("askCommune", v)} label="طلب البلدية في الاستمارة" />
          <Toggle checked={s.allowDesk} onChange={(v) => set("allowDesk", v)} label="خيار التوصيل للمكتب" />
        </div>
        <Button onClick={async () => { try { await api("/admin/settings", { method: "PATCH", json: s }); toast("تم الحفظ"); } catch (e) { toast(e instanceof Error ? e.message : "خطأ", "err"); } }}>حفظ الإعدادات</Button>
      </Card>

      <Card className="p-4 space-y-3">
        <h2 className="font-extrabold">مفاتيح API</h2>
        <p className="text-sm text-stone-500">
          للتطبيق المحمول أو أي مشروع آخر. أرسل المفتاح في الترويسة <code dir="ltr" className="rounded bg-stone-100 px-1">Authorization: Bearer sk_...</code>.{" "}
          <a href="/docs" target="_blank" className="underline">توثيق الـ API</a>
        </p>
        <div className="flex gap-2">
          <Input placeholder="اسم المفتاح (مثال: تطبيق الهاتف)" value={tokName} onChange={(e) => setTokName(e.target.value)} />
          <Button
            disabled={!tokName}
            onClick={async () => {
              const r = await api<{ token: string }>("/admin/api-tokens", { method: "POST", json: { name: tokName } });
              setNewTok(r.token);
              setTokName("");
              loadTokens();
            }}
          >
            إنشاء
          </Button>
        </div>
        {newTok && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm">
            <div className="font-bold mb-1">انسخ المفتاح الآن، لن يظهر مرة أخرى:</div>
            <code dir="ltr" className="block break-all bg-white rounded p-2 select-all">{newTok}</code>
          </div>
        )}
        <div className="divide-y divide-stone-100">
          {tokens.map((t) => (
            <div key={t.id} className="flex items-center justify-between py-2 text-sm">
              <div>
                <div className="font-bold">{t.name}</div>
                <div className="text-xs text-stone-500">أنشئ {formatDate(t.createdAt)} · آخر استعمال {t.lastUsedAt ? formatDate(t.lastUsedAt) : "—"}</div>
              </div>
              <Button size="sm" variant="ghost" onClick={async () => { if (confirm("إلغاء المفتاح؟")) { await api(`/admin/api-tokens/${t.id}`, { method: "DELETE" }); loadTokens(); } }}>إلغاء</Button>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-4 space-y-3">
        <h2 className="font-extrabold">تغيير كلمة المرور</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <Input type="password" placeholder="كلمة المرور الحالية" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
          <Input type="password" placeholder="كلمة المرور الجديدة (8 أحرف على الأقل)" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} />
        </div>
        <Button variant="secondary" onClick={async () => { try { await api("/auth/password", { method: "POST", json: pw }); toast("تم تغيير كلمة المرور"); setPw({ currentPassword: "", newPassword: "" }); } catch (e) { toast(e instanceof Error ? e.message : "خطأ", "err"); } }}>تغيير</Button>
      </Card>
    </div>
  );
}
