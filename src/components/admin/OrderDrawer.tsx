"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { Button, Input, Label, Select, Spinner, Textarea, cx, useToast } from "./ui";
import { StatusBadge, waLink, type WilayaOpt } from "./OrdersPanel";
import { useCommunes } from "./useCommunes";
import { CARRIERS, STATUS_LABELS, TRANSITIONS, type OrderStatus } from "@/lib/status";
import { dzd, formatDate } from "@/lib/format";

type Item = { id: number; productId: number | null; productName: string; quantity: number; unitPrice: number; lineTotal: number; offerLabel: string | null };
type Event = { id: number; fromStatus: OrderStatus | null; toStatus: OrderStatus | null; message: string | null; adminName: string | null; createdAt: string };
type Order = {
  id: number;
  customerName: string;
  phone: string;
  wilayaCode: number;
  wilayaName: string | null;
  communeId: number | null;
  communeName: string | null;
  address: string | null;
  deliveryType: "home" | "desk";
  subtotal: number;
  shippingCost: number;
  discount: number;
  total: number;
  status: OrderStatus;
  carrier: string | null;
  trackingNumber: string | null;
  carrierStatus?: string | null;
  ip?: string | null;
  riskScore?: number;
  riskReasons?: string[];
  note: string | null;
  customerNote: string | null;
  source: string | null;
  callAttempts: number;
  createdAt: string;
  items: Item[];
  events: Event[];
  previousOrders: { id: number; status: OrderStatus; total: number; createdAt: string }[];
};

const EDITABLE: OrderStatus[] = ["pending", "callback", "confirmed", "cancelled", "spam", "failed"];

export function OrderDrawer({ id, wilayas, onClose, onChanged, onShip }: { id: number; wilayas: WilayaOpt[]; onClose: () => void; onChanged: () => void; onShip: (id: number) => void }) {
  const toast = useToast();
  const [o, setO] = useState<Order | null>(null);
  const [form, setForm] = useState<Partial<Omit<Order, "items">> & { items?: { productId: number; quantity: number; name: string }[] }>({});
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState("");
  const communes = useCommunes(form.wilayaCode);

  const apply = useCallback((r: Order) => {
    setO(r);
    setForm({
      customerName: r.customerName,
      phone: r.phone,
      wilayaCode: r.wilayaCode,
      communeId: r.communeId,
      address: r.address,
      deliveryType: r.deliveryType,
      note: r.note,
      shippingCost: r.shippingCost,
      discount: r.discount,
      items: r.items.filter((i) => i.productId).map((i) => ({ productId: i.productId!, quantity: i.quantity, name: i.productName })),
    });
  }, []);
  const load = useCallback(() => api<Order>(`/admin/orders/${id}`).then(apply), [id, apply]);

  useEffect(() => {
    api<Order>(`/admin/orders/${id}`)
      .then(apply)
      .catch((e) => toast(e.message, "err"));
  }, [id, apply, toast]);

  async function setStatus(s: OrderStatus) {
    try {
      await api(`/admin/orders/${id}/status`, { method: "POST", json: { status: s, note: note || undefined } });
      toast(STATUS_LABELS[s]);
      setNote("");
      await load();
      onChanged();
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
    }
  }

  async function save() {
    if (!o) return;
    setSaving(true);
    try {
      const itemsChanged = JSON.stringify(form.items?.map((i) => [i.productId, i.quantity])) !== JSON.stringify(o.items.filter((i) => i.productId).map((i) => [i.productId, i.quantity]));
      const locChanged = form.wilayaCode !== o.wilayaCode || form.communeId !== o.communeId || form.deliveryType !== o.deliveryType;
      await api(`/admin/orders/${id}`, {
        method: "PATCH",
        json: {
          customerName: form.customerName,
          phone: form.phone,
          wilayaCode: form.wilayaCode,
          communeId: form.communeId ?? null,
          address: form.address ?? null,
          deliveryType: form.deliveryType,
          note: form.note ?? null,
          discount: form.discount,
          ...(locChanged ? {} : { shippingCost: form.shippingCost }),
          ...(itemsChanged && form.items?.length ? { items: form.items.map((i) => ({ productId: i.productId, quantity: i.quantity })) } : {}),
        },
      });
      toast("تم الحفظ");
      await load();
      onChanged();
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
    } finally {
      setSaving(false);
    }
  }

  // Lock the page behind the drawer so the mouse wheel scrolls the drawer.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const editable = o ? EDITABLE.includes(o.status) : false;
  const next = o ? TRANSITIONS[o.status] : [];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onMouseDown={onClose}>
      <div className="h-dvh w-full max-w-xl overflow-y-auto overscroll-contain bg-white shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-extrabold num">#{id}</h2>
            {o && <StatusBadge s={o.status} />}
          </div>
          <button onClick={onClose} className="size-8 rounded-lg hover:bg-slate-100 text-xl" aria-label="إغلاق">×</button>
        </div>
        {!o ? (
          <Spinner />
        ) : (
          <div className="p-5 space-y-6">
            {/* quick actions */}
            <div className="rounded-2xl bg-slate-50 p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <a href={`tel:${o.phone}`} className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-bold text-white">📞 اتصال <span className="num">{o.phone}</span></a>
                <a href={waLink(o.phone)} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center rounded-lg bg-green-600 px-4 text-sm font-bold text-white">واتساب</a>
                {o.callAttempts > 0 && <span className="text-xs text-sky-700">محاولات الاتصال: {o.callAttempts}</span>}
              </div>
              {next.length > 0 && (
                <>
                  <Input placeholder="ملاحظة مع تغيير الحالة (اختياري)" value={note} onChange={(e) => setNote(e.target.value)} />
                  <div className="flex flex-wrap gap-2">
                    {next.map((s) => (
                      <Button key={s} size="sm" variant={s === "confirmed" || s === "delivered" ? "success" : s === "cancelled" || s === "failed" ? "danger" : "secondary"} onClick={() => setStatus(s)}>
                        {s === "callback" ? "لم يرد / إعادة الاتصال" : STATUS_LABELS[s]}
                      </Button>
                    ))}
                  </div>
                </>
              )}
              <div className="flex items-center gap-2 border-t border-slate-200 pt-3">
                {o.carrier ? (
                  <span className="text-sm">
                    شركة الشحن: <b>{CARRIERS.find((c) => c.id === o.carrier)?.name ?? o.carrier}</b>
                    {o.trackingNumber && <span className="num"> · {o.trackingNumber}</span>}
                    {o.carrierStatus && <span className="block text-xs text-slate-500">آخر حالة: {o.carrierStatus}</span>}
                  </span>
                ) : o.status === "confirmed" ? (
                  <Button onClick={() => onShip(o.id)}>إرسال لشركة الشحن</Button>
                ) : (
                  <span className="text-xs text-slate-500">🔒 يجب تأكيد الطلب قبل إرساله لشركة الشحن</span>
                )}
              </div>
              {o.carrier === "dhd" && o.trackingNumber && (
                <ParcelActions id={o.id} canCancel={o.status === "shipped"} onDone={async () => { await load(); onChanged(); }} />
              )}
            </div>

            <FraudBox o={o} onDone={async () => { await load(); onChanged(); }} />

            {/* customer */}
            <section className="space-y-3">
              <h3 className="font-extrabold">معلومات العميل</h3>
              <div className="grid grid-cols-2 gap-3">
                <Label label="الاسم"><Input disabled={!editable} value={form.customerName ?? ""} onChange={(e) => setForm({ ...form, customerName: e.target.value })} /></Label>
                <Label label="الهاتف"><Input disabled={!editable} dir="ltr" value={form.phone ?? ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Label>
                <Label label="الولاية">
                  <Select disabled={!editable} value={form.wilayaCode ?? ""} onChange={(e) => setForm({ ...form, wilayaCode: Number(e.target.value), communeId: null })}>
                    {wilayas.map((w) => <option key={w.code} value={w.code}>{w.code} - {w.nameAr}</option>)}
                  </Select>
                </Label>
                <Label label="البلدية">
                  <Select disabled={!editable} value={form.communeId ?? ""} onChange={(e) => setForm({ ...form, communeId: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">—</option>
                    {communes.map((c) => <option key={c.id} value={c.id}>{c.nameAr}</option>)}
                  </Select>
                </Label>
                <Label label="العنوان" className="col-span-2"><Input disabled={!editable} value={form.address ?? ""} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Label>
                <Label label="نوع التوصيل">
                  <Select disabled={!editable} value={form.deliveryType} onChange={(e) => setForm({ ...form, deliveryType: e.target.value as "home" | "desk" })}>
                    <option value="home">للمنزل</option>
                    <option value="desk">للمكتب (Stop desk)</option>
                  </Select>
                </Label>
                <Label label="المصدر"><Input disabled value={o.source ?? "المتجر"} /></Label>
              </div>
              {o.customerNote && <p className="rounded-lg bg-amber-50 p-3 text-sm">ملاحظة العميل: {o.customerNote}</p>}
            </section>

            {/* items */}
            <section className="space-y-2">
              <h3 className="font-extrabold">المنتجات</h3>
              {o.items.map((it) => {
                const f = form.items?.find((x) => x.productId === it.productId);
                return (
                  <div key={it.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm">
                    <div>
                      <div className="font-bold">{it.productName}</div>
                      {it.offerLabel && <div className="text-xs text-slate-500">{it.offerLabel}</div>}
                    </div>
                    <div className="flex items-center gap-3">
                      {editable && f && !["confirmed", "failed"].includes(o.status) ? (
                        <Input
                          type="number"
                          min={1}
                          className="w-16 text-center"
                          value={f.quantity}
                          onChange={(e) =>
                            setForm({ ...form, items: form.items!.map((x) => (x.productId === it.productId ? { ...x, quantity: Math.max(1, Number(e.target.value)) } : x)) })
                          }
                        />
                      ) : (
                        <span className="num">×{it.quantity}</span>
                      )}
                      <span className="font-bold">{dzd(it.lineTotal)}</span>
                    </div>
                  </div>
                );
              })}
              <div className="rounded-xl bg-slate-50 p-3 text-sm space-y-1.5">
                <div className="flex justify-between"><span>المنتجات</span><b>{dzd(o.subtotal)}</b></div>
                <div className="flex justify-between items-center">
                  <span>التوصيل</span>
                  {editable ? (
                    <Input type="number" className="w-28 h-8" value={form.shippingCost ?? 0} onChange={(e) => setForm({ ...form, shippingCost: Number(e.target.value) })} />
                  ) : (
                    <b>{dzd(o.shippingCost)}</b>
                  )}
                </div>
                <div className="flex justify-between items-center">
                  <span>تخفيض</span>
                  {editable ? (
                    <Input type="number" className="w-28 h-8" value={form.discount ?? 0} onChange={(e) => setForm({ ...form, discount: Number(e.target.value) })} />
                  ) : (
                    <b>{dzd(o.discount)}</b>
                  )}
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-1.5 text-base"><span className="font-extrabold">المجموع</span><b>{dzd(o.total)}</b></div>
              </div>
            </section>

            <Label label="ملاحظة داخلية">
              <Textarea value={form.note ?? ""} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="تظهر للفريق فقط" />
            </Label>
            <Button className="w-full" loading={saving} onClick={save}>حفظ التعديلات</Button>
            {!editable && <p className="text-xs text-slate-500 text-center">الطلب لدى شركة الشحن: يمكن تعديل الملاحظة فقط.</p>}

            {o.previousOrders.length > 0 && (
              <section>
                <h3 className="font-extrabold mb-2">طلبات سابقة لنفس الرقم ({o.previousOrders.length})</h3>
                <div className="space-y-1">
                  {o.previousOrders.map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-sm rounded-lg bg-slate-50 px-3 py-2">
                      <span className="num">#{p.id}</span>
                      <span className="text-xs text-slate-500">{formatDate(p.createdAt)}</span>
                      <StatusBadge s={p.status} />
                      <b>{dzd(p.total)}</b>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              <h3 className="font-extrabold mb-2">السجل</h3>
              <ol className="relative border-s-2 border-slate-200 ms-2 space-y-3">
                {o.events.map((e) => (
                  <li key={e.id} className="ms-4">
                    <span className={cx("absolute -start-[7px] mt-1.5 size-3 rounded-full", e.toStatus ? "bg-brand" : "bg-slate-300")} />
                    <div className="text-sm">
                      {e.toStatus && (
                        <span className="font-bold">
                          {e.fromStatus ? `${STATUS_LABELS[e.fromStatus]} ← ` : ""}
                          {STATUS_LABELS[e.toStatus]}
                        </span>
                      )}
                      {e.message && <span className="text-slate-600"> {e.message}</span>}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {formatDate(e.createdAt)}
                      {e.adminName ? ` · ${e.adminName}` : ""}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

/** DHD (ECOTRACK) parcel tools: label, pickup, return request, cancel, timeline. */
function ParcelActions({ id, canCancel, onDone }: { id: number; canCancel: boolean; onDone: () => Promise<void> }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<{ status: string; date: string }[] | null>(null);
  async function run(action: "validate" | "return" | "delete" | "history", ok: string, ask?: string) {
    if (ask && !window.confirm(ask)) return;
    setBusy(action);
    try {
      const r = await api<{ items?: { status: string; date: string }[] }>(`/admin/orders/${id}/carrier`, { method: "POST", json: { action } });
      if (action === "history") setTimeline(r.items ?? []);
      else {
        toast(ok);
        await onDone();
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
    } finally {
      setBusy(null);
    }
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <a href={`/api/v1/admin/orders/${id}/label`} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold hover:bg-slate-100">🖨️ طباعة الملصق</a>
        <Button size="sm" variant="secondary" loading={busy === "history"} onClick={() => run("history", "")}>مسار الطرد</Button>
        <Button size="sm" variant="secondary" loading={busy === "validate"} onClick={() => run("validate", "تم طلب الاستلام")}>تأكيد وطلب الاستلام</Button>
        <Button size="sm" variant="secondary" loading={busy === "return"} onClick={() => run("return", "تم إرسال طلب الإرجاع", "طلب إرجاع هذا الطرد من DHD؟")}>طلب إرجاع</Button>
        {canCancel && (
          <Button size="sm" variant="danger" loading={busy === "delete"} onClick={() => run("delete", "أُلغي الطرد ورجع الطلب إلى مؤكد", "إلغاء الطرد من DHD؟ يعمل فقط قبل أن يستلمه الموزع.")}>إلغاء الطرد</Button>
        )}
      </div>
      {timeline && (
        <ol className="space-y-1 rounded-lg bg-white p-3 text-xs">
          {timeline.length === 0 && <li className="text-slate-400">لا توجد حالات بعد</li>}
          {timeline.map((t, i) => (
            <li key={i} className="flex justify-between gap-3"><span className={i === 0 ? "font-bold" : ""}>{t.status}</span><span className="num text-slate-400">{t.date}</span></li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** Risk reasons and one-click blocking of the phone / IP. */
function FraudBox({ o, onDone }: { o: Order; onDone: () => Promise<void> }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const score = o.riskScore ?? 0;
  async function block(what: { phone?: boolean; ip?: boolean }, markSpam: boolean) {
    const label = [what.phone && o.phone, what.ip && o.ip].filter(Boolean).join(" و ");
    if (!window.confirm(`حظر ${label}؟ لن يستطيع الطلب مرة أخرى.`)) return;
    setBusy(true);
    try {
      await api(`/admin/orders/${o.id}/block`, { method: "POST", json: what });
      if (markSpam && TRANSITIONS[o.status].includes("spam")) await api(`/admin/orders/${o.id}/status`, { method: "POST", json: { status: "spam" } });
      toast("تم الحظر");
      await onDone();
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={cx("rounded-2xl border p-4 space-y-2", score >= 60 ? "border-red-200 bg-red-50" : score >= 30 ? "border-amber-200 bg-amber-50" : "border-slate-200")}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-extrabold">حماية من الطلبات المزيفة</h3>
        <span className={cx("rounded-full px-2 py-0.5 text-xs font-bold", score >= 60 ? "bg-red-600 text-white" : score >= 30 ? "bg-amber-500 text-white" : "bg-emerald-100 text-emerald-700")}>نسبة الخطر {score}%</span>
      </div>
      {(o.riskReasons ?? []).length > 0 && (
        <ul className="list-disc ps-5 text-sm text-slate-700">{o.riskReasons!.map((r) => <li key={r}>{r}</li>)}</ul>
      )}
      {o.ip && <p className="text-xs text-slate-500">عنوان IP: <span dir="ltr" className="num">{o.ip}</span></p>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="danger" disabled={busy} onClick={() => block({ phone: true, ip: !!o.ip }, true)}>حظر الرقم و IP واعتباره مزيف</Button>
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => block({ phone: true }, false)}>حظر الرقم فقط</Button>
        {o.ip && <Button size="sm" variant="secondary" disabled={busy} onClick={() => block({ ip: true }, false)}>حظر IP فقط</Button>}
      </div>
    </section>
  );
}
