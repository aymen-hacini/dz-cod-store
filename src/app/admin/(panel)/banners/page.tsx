"use client";
import { Img } from "@/components/Img";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/components/admin/api";
import { Button, Card, Empty, Input, Label, Modal, PageHeader, Spinner, Toggle, useToast } from "@/components/admin/ui";
import { ImagesInput } from "@/components/admin/ImagesInput";

type B = { id: number; title: string | null; image: string; mobileImage: string | null; link: string | null; sort: number; active: boolean };
type Edit = Partial<B>;

export default function Banners() {
  const toast = useToast();
  const [rows, setRows] = useState<B[] | null>(null);
  const [edit, setEdit] = useState<Edit | null>(null);
  const load = useCallback(() => api<{ items: B[] }>("/admin/banners").then((r) => setRows(r.items)), []);
  useEffect(() => { load(); }, [load]);

  async function save() {
    if (!edit?.image) return toast("الصورة مطلوبة", "err");
    try {
      const body = { title: edit.title ?? null, image: edit.image, mobileImage: edit.mobileImage ?? null, link: edit.link || null, sort: edit.sort ?? 0, active: edit.active ?? true };
      if (edit.id) await api(`/admin/banners/${edit.id}`, { method: "PATCH", json: body });
      else await api("/admin/banners", { method: "POST", json: body });
      toast("تم الحفظ");
      setEdit(null);
      load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
    }
  }

  return (
    <div>
      <PageHeader title="البانرات" subtitle="صور الواجهة في الصفحة الرئيسية" actions={<Button onClick={() => setEdit({ active: true, sort: (rows?.length ?? 0) + 1 })}>+ بانر</Button>} />
      <Card>
        {!rows ? <Spinner /> : rows.length === 0 ? <Empty>لا توجد بانرات</Empty> : (
          <div className="grid sm:grid-cols-2 gap-3 p-3">
            {rows.map((b) => (
              <div key={b.id} className="rounded-xl border border-slate-200 overflow-hidden">
                <Img src={b.image} sizes="(min-width: 640px) 50vw, 100vw" loading="lazy" className="w-full h-36 object-cover" />
                <div className="flex items-center justify-between p-2 text-sm">
                  <span className="font-bold truncate">{b.title || "بدون عنوان"} {!b.active && <span className="text-xs text-slate-400">(مخفي)</span>}</span>
                  <span className="flex gap-1">
                    <Button size="sm" variant="secondary" onClick={() => setEdit(b)}>تعديل</Button>
                    <Button size="sm" variant="ghost" onClick={async () => { if (confirm("حذف؟")) { await api(`/admin/banners/${b.id}`, { method: "DELETE" }); load(); } }}>حذف</Button>
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "تعديل البانر" : "بانر جديد"}>
        {edit && (
          <div className="space-y-3">
            <Label label="العنوان"><Input value={edit.title ?? ""} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Label>
            <Label label="الصورة (كمبيوتر)" hint="مقاس مقترح 1600×600"><ImagesInput max={1} value={edit.image ? [edit.image] : []} onChange={(v) => setEdit({ ...edit, image: v[0] })} /></Label>
            <Label label="صورة الهاتف (اختياري)" hint="مقاس مقترح 800×800"><ImagesInput max={1} value={edit.mobileImage ? [edit.mobileImage] : []} onChange={(v) => setEdit({ ...edit, mobileImage: v[0] ?? null })} /></Label>
            <Label label="الرابط عند الضغط"><Input dir="ltr" placeholder="/products/..." value={edit.link ?? ""} onChange={(e) => setEdit({ ...edit, link: e.target.value })} /></Label>
            <Label label="الترتيب"><Input type="number" value={edit.sort ?? 0} onChange={(e) => setEdit({ ...edit, sort: Number(e.target.value) })} /></Label>
            <Toggle checked={edit.active ?? true} onChange={(v) => setEdit({ ...edit, active: v })} label="ظاهر" />
            <Button className="w-full" onClick={save}>حفظ</Button>
          </div>
        )}
      </Modal>
    </div>
  );
}
