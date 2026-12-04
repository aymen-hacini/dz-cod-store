"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/components/admin/api";
import { Button, Card, Empty, Input, Label, Modal, PageHeader, Select, Spinner, Toggle, useToast } from "@/components/admin/ui";
import { ImagesInput } from "@/components/admin/ImagesInput";

type Offer = { qty: number; price: number; label?: string };
type Row = { id: number; slug: string; title: string; productId: number; productName: string | null; active: boolean; orders: number };
type Full = { id?: number; slug?: string; title: string; productId: number | ""; headline: string | null; images: string[]; offers: Offer[] | null; active: boolean };

export default function LandingPages() {
  const toast = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [products, setProducts] = useState<{ id: number; name: string }[]>([]);
  const [edit, setEdit] = useState<Full | null>(null);
  const load = useCallback(() => api<{ items: Row[] }>("/admin/landing-pages").then((r) => setRows(r.items)), []);
  useEffect(() => {
    load();
    api<{ items: { id: number; name: string }[] }>("/admin/products?limit=200").then((r) => setProducts(r.items));
  }, [load]);

  async function save() {
    if (!edit || !edit.productId) return toast("اختر المنتج", "err");
    try {
      const body = { title: edit.title, slug: edit.slug || undefined, productId: Number(edit.productId), headline: edit.headline || null, images: edit.images, offers: edit.offers?.length ? edit.offers : null, active: edit.active };
      if (edit.id) await api(`/admin/landing-pages/${edit.id}`, { method: "PATCH", json: body });
      else await api("/admin/landing-pages", { method: "POST", json: body });
      toast("تم الحفظ");
      setEdit(null);
      load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
    }
  }

  return (
    <div>
      <PageHeader
        title="صفحات الهبوط"
        subtitle="صفحة بدون قوائم لكل منتج، للإعلانات. الصور تعرض واحدة تحت الأخرى ثم استمارة الطلب."
        actions={<Button onClick={() => setEdit({ title: "", productId: "", headline: "", images: [], offers: null, active: true })}>+ صفحة جديدة</Button>}
      />
      <Card>
        {!rows ? <Spinner /> : rows.length === 0 ? <Empty>لا توجد صفحات بعد. منشئ الصفحات بالذكاء الاصطناعي يأتي في المرحلة 3.</Empty> : (
          <div className="divide-y divide-stone-100">
            {rows.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                <div className="flex-1 min-w-48">
                  <div className="font-bold">{r.title} {!r.active && <span className="text-xs text-stone-400">(متوقفة)</span>}</div>
                  <div className="text-xs text-stone-500">{r.productName} · {r.orders} طلب</div>
                </div>
                <a href={`/lp/${r.slug}`} target="_blank" className="text-xs underline num" dir="ltr">/lp/{r.slug}</a>
                <Button size="sm" variant="secondary" onClick={() => navigator.clipboard.writeText(`${location.origin}/lp/${r.slug}`).then(() => toast("تم نسخ الرابط"))}>نسخ الرابط</Button>
                <Button size="sm" variant="secondary" onClick={async () => { const f = await api<Full>(`/admin/landing-pages/${r.id}`); setEdit(f); }}>تعديل</Button>
                <Button size="sm" variant="ghost" onClick={async () => { if (confirm("حذف؟")) { await api(`/admin/landing-pages/${r.id}`, { method: "DELETE" }); load(); } }}>حذف</Button>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "تعديل الصفحة" : "صفحة هبوط جديدة"} wide>
        {edit && (
          <div className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <Label label="اسم الصفحة"><Input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Label>
              <Label label="الرابط (slug)" hint="مثال: quran-60hizb"><Input dir="ltr" value={edit.slug ?? ""} onChange={(e) => setEdit({ ...edit, slug: e.target.value })} /></Label>
              <Label label="المنتج">
                <Select value={edit.productId} onChange={(e) => setEdit({ ...edit, productId: e.target.value ? Number(e.target.value) : "" })}>
                  <option value="">اختر</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </Label>
              <Label label="عنوان أعلى الصفحة (اختياري)"><Input value={edit.headline ?? ""} onChange={(e) => setEdit({ ...edit, headline: e.target.value })} /></Label>
            </div>
            <Label label="الصور" hint="إذا تركتها فارغة تستعمل صور صفحة المنتج"><ImagesInput tall value={edit.images} onChange={(v) => setEdit({ ...edit, images: v })} /></Label>
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-stone-600">عروض خاصة بهذه الصفحة (اختياري)</span>
                <Button size="sm" variant="secondary" onClick={() => setEdit({ ...edit, offers: [...(edit.offers ?? []), { qty: (edit.offers?.length ?? 0) + 1, price: 0, label: "" }] })}>+ عرض</Button>
              </div>
              {(edit.offers ?? []).map((o, i) => (
                <div key={i} className="grid grid-cols-[70px_1fr_1fr_auto] gap-2 mb-2">
                  <Input type="number" min={1} value={o.qty} onChange={(e) => setEdit({ ...edit, offers: edit.offers!.map((x, j) => (j === i ? { ...x, qty: Number(e.target.value) } : x)) })} />
                  <Input type="number" placeholder="السعر" value={o.price} onChange={(e) => setEdit({ ...edit, offers: edit.offers!.map((x, j) => (j === i ? { ...x, price: Number(e.target.value) } : x)) })} />
                  <Input placeholder="العنوان" value={o.label ?? ""} onChange={(e) => setEdit({ ...edit, offers: edit.offers!.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
                  <Button variant="ghost" onClick={() => setEdit({ ...edit, offers: edit.offers!.filter((_, j) => j !== i) })}>✕</Button>
                </div>
              ))}
            </div>
            <Toggle checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} label="الصفحة مفعلة" />
            <Button className="w-full" onClick={save}>حفظ</Button>
          </div>
        )}
      </Modal>
    </div>
  );
}
