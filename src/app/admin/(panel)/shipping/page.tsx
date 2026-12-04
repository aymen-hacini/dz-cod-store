"use client";
import { Fragment, useCallback, useEffect, useState } from "react";
import { api } from "@/components/admin/api";
import { Button, Card, Input, PageHeader, Spinner, Toggle, useToast } from "@/components/admin/ui";

type W = { code: number; nameAr: string; nameFr: string; homePrice: number; deskPrice: number; deskAvailable: boolean; active: boolean };
type C = { id: number; nameAr: string; homePrice: number | null; active: boolean };

export default function Shipping() {
  const toast = useToast();
  const [rows, setRows] = useState<W[] | null>(null);
  const [dirty, setDirty] = useState<Record<number, Partial<W>>>({});
  const [open, setOpen] = useState<number | null>(null);
  const [communes, setCommunes] = useState<C[]>([]);
  const [bulk, setBulk] = useState({ home: "", desk: "" });
  const [saving, setSaving] = useState(false);
  const load = useCallback(() => api<{ items: W[] }>("/admin/shipping/wilayas").then((r) => setRows(r.items)), []);
  useEffect(() => { load(); }, [load]);

  const val = (w: W) => ({ ...w, ...dirty[w.code] });
  const change = (code: number, p: Partial<W>) => setDirty((d) => ({ ...d, [code]: { ...d[code], ...p } }));

  async function saveAll() {
    const items = Object.entries(dirty).map(([code, p]) => ({ code: Number(code), ...p }));
    if (!items.length) return;
    setSaving(true);
    try {
      await api("/admin/shipping/wilayas", { method: "PATCH", json: { items } });
      toast(`تم حفظ ${items.length} ولاية`);
      setDirty({});
      load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
    } finally {
      setSaving(false);
    }
  }

  async function toggleOpen(code: number) {
    if (open === code) return setOpen(null);
    setOpen(code);
    setCommunes([]);
    const r = await api<{ items: C[] }>(`/admin/shipping/wilayas/${code}`);
    setCommunes(r.items);
  }

  async function saveCommune(id: number, p: Partial<C>) {
    try {
      await api(`/admin/shipping/communes/${id}`, { method: "PATCH", json: p });
      setCommunes((cs) => cs.map((c) => (c.id === id ? { ...c, ...p } : c)));
      toast("تم الحفظ");
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
    }
  }

  const n = Object.keys(dirty).length;
  return (
    <div>
      <PageHeader
        title="أسعار التوصيل"
        subtitle="سعر لكل ولاية (منزل / مكتب). يمكن تحديد سعر خاص لبلدية معينة للتوصيل للمنزل."
        actions={<Button loading={saving} disabled={!n} onClick={saveAll}>حفظ التغييرات {n ? `(${n})` : ""}</Button>}
      />
      <Card className="p-3 mb-4 flex flex-wrap items-end gap-2 text-sm">
        <span className="font-bold">تطبيق على كل الولايات:</span>
        <Input type="number" placeholder="منزل" className="w-28" value={bulk.home} onChange={(e) => setBulk({ ...bulk, home: e.target.value })} />
        <Input type="number" placeholder="مكتب" className="w-28" value={bulk.desk} onChange={(e) => setBulk({ ...bulk, desk: e.target.value })} />
        <Button
          variant="secondary"
          onClick={() => {
            if (!rows) return;
            const d: Record<number, Partial<W>> = { ...dirty };
            rows.forEach((w) => {
              d[w.code] = { ...d[w.code], ...(bulk.home ? { homePrice: Number(bulk.home) } : {}), ...(bulk.desk ? { deskPrice: Number(bulk.desk) } : {}) };
            });
            setDirty(d);
          }}
        >
          تطبيق (ثم احفظ)
        </Button>
      </Card>
      <Card>
        {!rows ? <Spinner /> : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-right"><th>الولاية</th><th>للمنزل (د.ج)</th><th>للمكتب (د.ج)</th><th>المكتب متاح</th><th>التوصيل مفعل</th><th></th></tr>
            </thead>
            <tbody>
              {rows.map((w0) => {
                const w = val(w0);
                return (
                  <Fragment key={w.code}>
                    <tr className={`border-t border-slate-100 [&>td]:px-3 [&>td]:py-1.5 ${dirty[w.code] ? "bg-amber-50" : ""}`}>
                      <td className="font-bold whitespace-nowrap">{String(w.code).padStart(2, "0")} - {w.nameAr}</td>
                      <td><Input type="number" min={0} className="w-24 h-8" value={w.homePrice} onChange={(e) => change(w.code, { homePrice: Number(e.target.value) })} /></td>
                      <td><Input type="number" min={0} className="w-24 h-8" value={w.deskPrice} disabled={!w.deskAvailable} onChange={(e) => change(w.code, { deskPrice: Number(e.target.value) })} /></td>
                      <td><Toggle checked={w.deskAvailable} onChange={(v) => change(w.code, { deskAvailable: v })} /></td>
                      <td><Toggle checked={w.active} onChange={(v) => change(w.code, { active: v })} /></td>
                      <td><button className="text-xs underline text-slate-500" onClick={() => toggleOpen(w.code)}>{open === w.code ? "إخفاء البلديات" : "البلديات"}</button></td>
                    </tr>
                    {open === w.code && (
                      <tr>
                        <td colSpan={6} className="bg-slate-50 p-3">
                          {!communes.length ? <Spinner /> : (
                            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                              {communes.map((c) => (
                                <div key={c.id} className="flex items-center gap-2 rounded-lg bg-white border border-slate-200 px-2 py-1.5">
                                  <span className="flex-1 text-xs font-semibold truncate">{c.nameAr}</span>
                                  <Input
                                    type="number"
                                    placeholder={String(w.homePrice)}
                                    className="w-20 h-7 text-xs"
                                    defaultValue={c.homePrice ?? ""}
                                    title="سعر خاص للمنزل (فارغ = سعر الولاية)"
                                    onBlur={(e) => {
                                      const v = e.target.value === "" ? null : Number(e.target.value);
                                      if (v !== c.homePrice) saveCommune(c.id, { homePrice: v });
                                    }}
                                  />
                                  <Toggle checked={c.active} onChange={(v) => saveCommune(c.id, { active: v })} />
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
