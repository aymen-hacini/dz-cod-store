"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/components/admin/api";
import { Button, Card, Empty, Input, PageHeader, Spinner, Toggle, cx, useToast } from "@/components/admin/ui";
import { dzd } from "@/lib/format";

type P = { id: number; name: string; slug: string; price: number; stock: number; trackStock: boolean; images: string[]; active: boolean; featured: boolean };

export default function Products() {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [low, setLow] = useState(false);
  const [rows, setRows] = useState<P[] | null>(null);
  const load = useCallback(() => api<{ items: P[] }>(`/admin/products?limit=200&q=${encodeURIComponent(q)}&lowStock=${low}`).then((r) => setRows(r.items)), [q, low]);
  useEffect(() => {
    const id = setTimeout(load, 250);
    return () => clearTimeout(id);
  }, [load]);

  async function setStock(id: number, stock: number) {
    try {
      await api(`/admin/products/${id}/stock`, { method: "POST", json: { set: stock } });
      toast("تم تحديث المخزون");
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
    }
  }

  return (
    <div>
      <PageHeader title="المنتجات والمخزون" actions={<Link href="/admin/products/new"><Button>+ منتج جديد</Button></Link>} />
      <Card>
        <div className="flex flex-wrap gap-3 items-center p-3 border-b border-stone-200">
          <Input placeholder="بحث بالاسم أو SKU" value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />
          <Toggle checked={low} onChange={setLow} label="مخزون منخفض (5 أو أقل)" />
        </div>
        {!rows ? <Spinner /> : rows.length === 0 ? <Empty>لا توجد منتجات</Empty> : (
          <table className="w-full text-sm">
            <thead className="bg-stone-50 text-xs text-stone-500"><tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-right"><th>المنتج</th><th>السعر</th><th>المخزون</th><th>الحالة</th></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className="border-t border-stone-100 [&>td]:px-3 [&>td]:py-2">
                  <td>
                    <Link href={`/admin/products/${p.id}`} className="flex items-center gap-3 hover:underline">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p.images[0] ? <img src={p.images[0]} alt="" className="size-11 rounded-lg object-cover" /> : <span className="size-11 rounded-lg bg-stone-100" />}
                      <span className="font-bold">{p.name}{p.featured && <span className="ms-2 text-xs text-amber-600">★</span>}</span>
                    </Link>
                  </td>
                  <td className="whitespace-nowrap">{dzd(p.price)}</td>
                  <td>
                    {p.trackStock ? (
                      <Input
                        type="number"
                        min={0}
                        defaultValue={p.stock}
                        className={cx("w-24 h-8", p.stock <= 5 && "border-red-400 text-red-600")}
                        onBlur={(e) => Number(e.target.value) !== p.stock && setStock(p.id, Number(e.target.value))}
                      />
                    ) : (
                      <span className="text-xs text-stone-400">غير متتبع</span>
                    )}
                  </td>
                  <td>{p.active ? <span className="text-xs font-bold text-emerald-600">منشور</span> : <span className="text-xs text-stone-400">مخفي</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <p className="mt-3 text-xs text-stone-500">الاستيراد والتصدير الجماعي للمنتجات (CSV/Excel) يأتي في المرحلة 2.</p>
    </div>
  );
}
