"use client";
import { useEffect, useState } from "react";
import { OfferFlags } from "./OfferFlags";
import { useRouter } from "next/navigation";
import { api } from "./api";
import { Button, Card, Input, Label, Select, Textarea, Toggle, useToast } from "./ui";
import { ImagesInput } from "./ImagesInput";
import { PixelFields, PixelTestButton, type PixelValue } from "./PixelFields";

type Offer = { qty: number; price: number; label?: string };
export type ProductData = {
  id?: number;
  name: string;
  slug: string;
  categoryId: number | null;
  shortDescription: string | null;
  description: string | null;
  price: number;
  comparePrice: number | null;
  cost: number | null;
  sku: string | null;
  stock: number;
  trackStock: boolean;
  images: string[];
  contentImages: string[];
  offers: Offer[];
  freeShipping: boolean;
  featured: boolean;
  active: boolean;
  pixels: PixelValue;
};

const EMPTY: ProductData = {
  name: "", slug: "", categoryId: null, shortDescription: "", description: "", price: 0, comparePrice: null, cost: null, sku: "",
  stock: 0, trackStock: true, images: [], contentImages: [], offers: [], freeShipping: false, featured: false, active: true, pixels: {},
};

const num = (v: string) => (v === "" ? null : Number(v));

export function ProductForm({ id }: { id?: number }) {
  const router = useRouter();
  const toast = useToast();
  const [p, setP] = useState<ProductData>(EMPTY);
  const [cats, setCats] = useState<{ id: number; name: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(!id);

  useEffect(() => {
    api<{ items: { id: number; name: string }[] }>("/admin/categories").then((r) => setCats(r.items));
    if (id) api<ProductData>(`/admin/products/${id}`).then((r) => { setP(r); setLoaded(true); });
  }, [id]);

  const set = <K extends keyof ProductData>(k: K, v: ProductData[K]) => setP((x) => ({ ...x, [k]: v }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    await persist();
  }

  async function persist() {
    setSaving(true);
    try {
      const body = {
        name: p.name, slug: p.slug || undefined, categoryId: p.categoryId, shortDescription: p.shortDescription || null, description: p.description || null,
        price: p.price, comparePrice: p.comparePrice, cost: p.cost, sku: p.sku || null, stock: p.stock, trackStock: p.trackStock,
        images: p.images, contentImages: p.contentImages, offers: p.offers.filter((o) => o.qty > 0), freeShipping: p.freeShipping, featured: p.featured, active: p.active,
        pixels: p.pixels ?? {},
      };
      if (id) {
        await api(`/admin/products/${id}`, { method: "PATCH", json: body });
        toast("تم الحفظ");
      } else {
        const r = await api<{ id: number }>("/admin/products", { method: "POST", json: body });
        toast("تمت إضافة المنتج");
        router.replace(`/admin/products/${r.id}`);
      }
      return true;
    } catch (err) {
      toast(err instanceof Error ? err.message : "خطأ", "err");
      return false;
    } finally {
      setSaving(false);
    }
  }

  if (!loaded) return null;
  return (
    <form onSubmit={save} className="grid gap-4 lg:grid-cols-3">
      <div className="lg:col-span-2 space-y-4">
        <Card className="p-4 space-y-3">
          <Label label="اسم المنتج"><Input required value={p.name} onChange={(e) => set("name", e.target.value)} /></Label>
          <Label label="وصف قصير" hint="يظهر تحت السعر"><Input value={p.shortDescription ?? ""} onChange={(e) => set("shortDescription", e.target.value)} /></Label>
          <Label label="الوصف"><Textarea rows={6} value={p.description ?? ""} onChange={(e) => set("description", e.target.value)} /></Label>
        </Card>
        <Card className="p-4 space-y-3">
          <h3 className="font-extrabold text-sm">صور المنتج</h3>
          <ImagesInput value={p.images} onChange={(v) => set("images", v)} />
        </Card>
        <Card className="p-4 space-y-3">
          <h3 className="font-extrabold text-sm">صور صفحة المنتج (الصور الطويلة)</h3>
          <p className="text-xs text-slate-500">تعرض واحدة تحت الأخرى قبل استمارة الطلب، مثل صفحة 60 حزب.</p>
          <ImagesInput tall value={p.contentImages} onChange={(v) => set("contentImages", v)} />
        </Card>
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm">العروض (حسب الكمية)</h3>
            <Button type="button" size="sm" variant="secondary" onClick={() => set("offers", [...p.offers, { qty: (p.offers.at(-1)?.qty ?? 0) + 1, price: p.price * ((p.offers.at(-1)?.qty ?? 0) + 1), label: "" }])}>+ عرض</Button>
          </div>
          <p className="text-xs text-slate-500">مثال: 1 قطعة بـ 3900، قطعتان بـ 7000. إذا اختار الزبون كمية بدون عرض، يحسب السعر العادي × الكمية.</p>
          {p.offers.map((o, i) => (
            <div key={i} className="grid grid-cols-[80px_1fr_1fr_auto] gap-2 items-end rounded-xl border border-slate-100 p-2">
              <Label label="الكمية"><Input type="number" min={1} value={o.qty} onChange={(e) => set("offers", p.offers.map((x, j) => (j === i ? { ...x, qty: Number(e.target.value) } : x)))} /></Label>
              <Label label="السعر الإجمالي"><Input type="number" min={0} value={o.price} onChange={(e) => set("offers", p.offers.map((x, j) => (j === i ? { ...x, price: Number(e.target.value) } : x)))} /></Label>
              <Label label="العنوان"><Input placeholder="باكين (وفر 800 د.ج)" value={o.label ?? ""} onChange={(e) => set("offers", p.offers.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} /></Label>
              <Button type="button" variant="ghost" onClick={() => set("offers", p.offers.filter((_, j) => j !== i))}>✕</Button>
              <OfferFlags offers={p.offers} i={i} onChange={(v) => set("offers", v)} />
            </div>
          ))}
        </Card>
        <Card className="p-4 space-y-3">
          <h2 className="font-extrabold">بكسل هذا المنتج</h2>
          <PixelFields
            value={p.pixels ?? {}}
            onChange={(v) => set("pixels", v)}
            fallbackNote="يعمل هذا البكسل في صفحة المنتج واستمارة الطلب وصفحة الشكر. اتركه فارغا لاستعمال البكسل العام للمتجر."
          />
          {id && <PixelTestButton productId={id} before={persist} />}
        </Card>
      </div>
      <div className="space-y-4">
        <Card className="p-4 space-y-3">
          <Toggle checked={p.active} onChange={(v) => set("active", v)} label="منشور في المتجر" />
          <Toggle checked={p.featured} onChange={(v) => set("featured", v)} label="منتج مميز (الصفحة الرئيسية)" />
          <Toggle checked={p.freeShipping} onChange={(v) => set("freeShipping", v)} label="توصيل مجاني" />
        </Card>
        <Card className="p-4 space-y-3">
          <Label label="السعر (د.ج)"><Input type="number" required min={0} value={p.price} onChange={(e) => set("price", Number(e.target.value))} /></Label>
          <Label label="السعر قبل التخفيض"><Input type="number" min={0} value={p.comparePrice ?? ""} onChange={(e) => set("comparePrice", num(e.target.value))} /></Label>
          <Label label="سعر التكلفة" hint="لا يظهر للزبون"><Input type="number" min={0} value={p.cost ?? ""} onChange={(e) => set("cost", num(e.target.value))} /></Label>
        </Card>
        <Card className="p-4 space-y-3">
          <Toggle checked={p.trackStock} onChange={(v) => set("trackStock", v)} label="تتبع المخزون" />
          {p.trackStock && <Label label="الكمية في المخزون" hint="تنقص عند تأكيد الطلب وتعود عند الإلغاء"><Input type="number" min={0} value={p.stock} onChange={(e) => set("stock", Number(e.target.value))} /></Label>}
          <Label label="SKU"><Input dir="ltr" value={p.sku ?? ""} onChange={(e) => set("sku", e.target.value)} /></Label>
        </Card>
        <Card className="p-4 space-y-3">
          <Label label="التصنيف">
            <Select value={p.categoryId ?? ""} onChange={(e) => set("categoryId", num(e.target.value))}>
              <option value="">بدون تصنيف</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Label>
          <Label label="الرابط (slug)" hint="يترك فارغا ليُولّد من الاسم"><Input dir="ltr" value={p.slug} onChange={(e) => set("slug", e.target.value)} /></Label>
          {id && p.slug && <a href={`/products/${p.slug}`} target="_blank" className="text-xs underline text-slate-500">عرض في المتجر ↗</a>}
        </Card>
        <div className="flex gap-2">
          <Button className="flex-1" loading={saving}>حفظ</Button>
          {id && (
            <Button
              type="button"
              variant="danger"
              onClick={async () => {
                if (!confirm("حذف المنتج نهائيا؟")) return;
                await api(`/admin/products/${id}`, { method: "DELETE" });
                router.replace("/admin/products");
              }}
            >
              حذف
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}
