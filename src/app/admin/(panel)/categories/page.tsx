"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/components/admin/api";
import { Button, Card, Empty, Input, Label, Modal, PageHeader, Spinner, Toggle, useToast } from "@/components/admin/ui";
import { ImagesInput } from "@/components/admin/ImagesInput";

type C = { id: number; name: string; slug: string; image: string | null; sort: number; active: boolean; productCount: number };
type Edit = Partial<C> & { name: string };

export default function Categories() {
  const toast = useToast();
  const [rows, setRows] = useState<C[] | null>(null);
  const [edit, setEdit] = useState<Edit | null>(null);
  const load = useCallback(() => api<{ items: C[] }>("/admin/categories").then((r) => setRows(r.items)), []);
  useEffect(() => { load(); }, [load]);

  async function save() {
    if (!edit) return;
    try {
      const body = { name: edit.name, slug: edit.slug || undefined, image: edit.image ?? null, sort: edit.sort ?? 0, active: edit.active ?? true };
      if (edit.id) await api(`/admin/categories/${edit.id}`, { method: "PATCH", json: body });
      else await api("/admin/categories", { method: "POST", json: body });
      toast("تم الحفظ");
      setEdit(null);
      load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
    }
  }

  return (
    <div>
      <PageHeader title="التصنيفات" actions={<Button onClick={() => setEdit({ name: "", active: true, sort: (rows?.length ?? 0) + 1 })}>+ تصنيف</Button>} />
      <Card>
        {!rows ? <Spinner /> : rows.length === 0 ? <Empty>لا توجد تصنيفات</Empty> : (
          <div className="divide-y divide-stone-100">
            {rows.map((c) => (
              <div key={c.id} className="flex items-center gap-3 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {c.image ? <img src={c.image} alt="" className="size-10 rounded-lg object-cover" /> : <span className="size-10 rounded-lg bg-stone-100" />}
                <div className="flex-1">
                  <div className="font-bold">{c.name} {!c.active && <span className="text-xs text-stone-400">(مخفي)</span>}</div>
                  <div className="text-xs text-stone-500" dir="ltr">/c/{c.slug} · {c.productCount} منتج</div>
                </div>
                <Button size="sm" variant="secondary" onClick={() => setEdit(c)}>تعديل</Button>
                <Button size="sm" variant="ghost" onClick={async () => { if (confirm("حذف التصنيف؟ المنتجات تبقى بدون تصنيف")) { await api(`/admin/categories/${c.id}`, { method: "DELETE" }); load(); } }}>حذف</Button>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "تعديل التصنيف" : "تصنيف جديد"}>
        {edit && (
          <div className="space-y-3">
            <Label label="الاسم"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Label>
            <Label label="الرابط (slug)"><Input dir="ltr" value={edit.slug ?? ""} onChange={(e) => setEdit({ ...edit, slug: e.target.value })} /></Label>
            <Label label="الترتيب"><Input type="number" value={edit.sort ?? 0} onChange={(e) => setEdit({ ...edit, sort: Number(e.target.value) })} /></Label>
            <Label label="الصورة"><ImagesInput max={1} value={edit.image ? [edit.image] : []} onChange={(v) => setEdit({ ...edit, image: v[0] ?? null })} /></Label>
            <Toggle checked={edit.active ?? true} onChange={(v) => setEdit({ ...edit, active: v })} label="ظاهر في المتجر" />
            <Button className="w-full" onClick={save}>حفظ</Button>
          </div>
        )}
      </Modal>
    </div>
  );
}
