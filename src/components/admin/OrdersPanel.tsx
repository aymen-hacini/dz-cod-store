"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "./api";
import { Button, Card, Empty, Input, Modal, PageHeader, Select, Spinner, cx, useToast } from "./ui";
import { OrderDrawer } from "./OrderDrawer";
import { NewOrderModal } from "./NewOrderModal";
import { CARRIERS, ORDER_STATUSES, STATUS_COLORS, STATUS_LABELS, STATUS_TILE, TRANSITIONS, type OrderStatus } from "@/lib/status";
import { dzd, formatDate } from "@/lib/format";

export type OrderRow = {
  id: number;
  customerName: string;
  phone: string;
  wilayaCode: number;
  wilayaName: string | null;
  communeName: string | null;
  address: string | null;
  deliveryType: "home" | "desk";
  total: number;
  status: OrderStatus;
  carrier: string | null;
  trackingNumber: string | null;
  carrierStatus?: string | null;
  riskScore?: number;
  riskReasons?: string[];
  note: string | null;
  callAttempts: number;
  products: string | null;
  createdAt: string;
};
type ListRes = { items: OrderRow[]; total: number; page: number; limit: number };
type Counts = Record<OrderStatus | "all", number>;
export type WilayaOpt = { code: number; nameAr: string };

const TABS: (OrderStatus | "all")[] = ["all", "pending", "callback", "confirmed", "cancelled", "shipped", "in_transit", "delivered", "returned", "failed", "spam"];

export function waLink(phone: string) {
  return `https://wa.me/213${phone.replace(/^0/, "")}`;
}

/** Fake-order risk computed at checkout. Hidden when low. */
export function RiskBadge({ score = 0, reasons = [] }: { score?: number; reasons?: string[] }) {
  if (score < 30) return null;
  const high = score >= 60;
  return (
    <div title={reasons.join("\n")} className={cx("mt-0.5 inline-block rounded px-1.5 text-[11px] font-bold", high ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800")}>
      {high ? "⚠ خطر مرتفع" : "مشبوه"} {score}%
    </div>
  );
}

export function StatusBadge({ s }: { s: OrderStatus }) {
  return <span className={cx("inline-block rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap", STATUS_COLORS[s])}>{STATUS_LABELS[s]}</span>;
}

export function OrdersPanel() {
  const toast = useToast();
  const [status, setStatusRaw] = useState<OrderStatus | "all">("pending");
  const [q, setQ] = useState("");
  const [qDebounced, setQDebounced] = useState("");
  const [wilayaCode, setWilayaCode] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListRes | null>(null);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [openId, setOpenId] = useState<number | null>(null);
  const [wilayas, setWilayas] = useState<WilayaOpt[]>([]);
  const [shipFor, setShipFor] = useState<number[] | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => {
      setQDebounced(q);
      setPage(1);
      setSelected(new Set());
    }, 350);
    return () => clearTimeout(id);
  }, [q]);

  /** Any filter change goes back to page 1 and clears the selection. */
  function resetPaging() {
    setPage(1);
    setSelected(new Set());
  }
  function setStatus(s: OrderStatus | "all") {
    setStatusRaw(s);
    resetPaging();
  }

  useEffect(() => {
    api<{ items: WilayaOpt[] }>("/locations/wilayas").then((r) => setWilayas(r.items));
  }, []);

  const filterQs = useMemo(() => {
    const p = new URLSearchParams();
    if (qDebounced) p.set("q", qDebounced);
    if (wilayaCode) p.set("wilayaCode", wilayaCode);
    if (from) p.set("from", new Date(from + "T00:00:00").toISOString());
    if (to) p.set("to", new Date(to + "T23:59:59").toISOString());
    return p;
  }, [qDebounced, wilayaCode, from, to]);

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  // New order rang in (see AdminAlerts): refresh the list right away.
  useEffect(() => {
    const on = () => load();
    window.addEventListener("orders:new", on);
    return () => window.removeEventListener("orders:new", on);
  }, [load]);

  // Opened from a notification: /admin/orders?open=123
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get("open"));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (id > 0) setOpenId(id);
  }, []);

  useEffect(() => {
    let off = false;
    const p = new URLSearchParams(filterQs);
    if (status !== "all") p.set("status", status);
    p.set("page", String(page));
    p.set("limit", "50");
    Promise.all([api<ListRes>(`/admin/orders?${p}`), api<Counts>(`/admin/orders/counts?${filterQs}`)])
      .then(([list, c]) => {
        if (off) return;
        setData(list);
        setCounts(c);
      })
      .catch((e) => !off && toast(e instanceof Error ? e.message : "خطأ", "err"));
    return () => {
      off = true;
    };
  }, [filterQs, status, page, toast, reloadKey]);

  // Light polling so new orders show up while the panel is open
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 60_000);
    return () => clearInterval(id);
  }, [load]);

  async function setRowStatus(id: number, s: OrderStatus) {
    try {
      await api(`/admin/orders/${id}/status`, { method: "POST", json: { status: s } });
      toast(`الطلب #${id}: ${STATUS_LABELS[s]}`);
      load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
    }
  }

  async function bulk(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const r = await api<{ ok: number; failed: number; results: { id: number; ok: boolean; error?: string }[] }>("/admin/orders/bulk", {
        method: "POST",
        json: { ids: [...selected], ...body },
      });
      if (r.failed) {
        const first = r.results.find((x) => !x.ok);
        toast(`تم ${r.ok}، فشل ${r.failed}: ${first?.error ?? ""}`, "err");
      } else toast(`تم تحديث ${r.ok} طلب`);
      setSelected(new Set());
      load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
    } finally {
      setBusy(false);
    }
  }

  function exportCsv(ids?: number[]) {
    const p = new URLSearchParams(filterQs);
    if (status !== "all") p.set("status", status);
    if (ids?.length) p.set("ids", ids.join(","));
    window.location.href = `/api/v1/admin/orders/export?${p}`;
  }

  const rows = data?.items ?? [];
  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const selectedRows = rows.filter((r) => selected.has(r.id));
  const unconfirmedSelected = selectedRows.filter((r) => r.status !== "confirmed").length;
  const pages = data ? Math.ceil(data.total / data.limit) : 1;

  return (
    <div>
      <PageHeader
        title="الطلبيات"
        actions={
          <>
            <Button variant="secondary" onClick={() => exportCsv()}>تصدير</Button>
            <Button onClick={() => setNewOpen(true)}>+ طلب جديد</Button>
          </>
        }
      />

      {/* status summary cards */}
      {/* phones: one swipeable row; larger screens: a grid */}
      <div className="no-scrollbar -mx-4 mb-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-3 pt-1 sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-10 [&>*]:w-[30%] [&>*]:shrink-0 [&>*]:snap-start sm:[&>*]:w-auto">
        {TABS.filter((s) => s !== "all").map((s) => (
          <StatusTile key={s} s={s as OrderStatus} active={status === s} count={counts?.[s]} onPick={() => setStatus(s)} />
        ))}
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-3">
          <div className="flex gap-1 overflow-x-auto no-scrollbar">
            {(["all", "pending", "confirmed", "cancelled", "callback"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setStatus(s)}
                className={cx("rounded-lg px-3 py-1.5 text-sm font-bold whitespace-nowrap", status === s ? "bg-brand text-white" : "text-slate-600 hover:bg-slate-100")}
              >
                {s === "all" ? "الكل" : STATUS_LABELS[s]}
                {counts && <span className="ms-1 opacity-60 num">({counts[s]})</span>}
              </button>
            ))}
          </div>
          <div className="ms-auto flex flex-wrap gap-2">
            <Input placeholder="بحث: الاسم، الهاتف، #رقم" value={q} onChange={(e) => setQ(e.target.value)} className="w-52" />
            <Select value={wilayaCode} onChange={(e) => { setWilayaCode(e.target.value); resetPaging(); }} className="w-40">
              <option value="">كل الولايات</option>
              {wilayas.map((w) => <option key={w.code} value={w.code}>{w.code} - {w.nameAr}</option>)}
            </Select>
            <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); resetPaging(); }} className="w-36" title="من" />
            <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); resetPaging(); }} className="w-36" title="إلى" />
          </div>
        </div>

        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 bg-amber-50 border-b border-amber-200 px-3 py-2 text-sm">
            <span className="font-bold">{selected.size} محدد</span>
            <Button size="sm" variant="success" loading={busy} onClick={() => bulk({ action: "status", status: "confirmed" })}>تأكيد</Button>
            <Button size="sm" variant="secondary" loading={busy} onClick={() => bulk({ action: "status", status: "callback" })}>إعادة الاتصال</Button>
            <Button size="sm" variant="secondary" loading={busy} onClick={() => bulk({ action: "status", status: "cancelled" })}>إلغاء</Button>
            <Button
              size="sm"
              variant="primary"
              disabled={unconfirmedSelected > 0}
              title={unconfirmedSelected ? "لا يمكن إرسال طلبات غير مؤكدة" : ""}
              onClick={() => setShipFor([...selected])}
            >
              إرسال لشركة الشحن
            </Button>
            {unconfirmedSelected > 0 && <span className="text-xs text-amber-700">({unconfirmedSelected} غير مؤكد، لا يمكن إرساله)</span>}
            <Button size="sm" variant="secondary" onClick={() => exportCsv([...selected])}>تصدير</Button>
            <Button
              size="sm"
              variant="danger"
              loading={busy}
              onClick={() => confirm(`حذف ${selected.size} طلب؟`) && bulk({ action: "delete" })}
            >
              حذف
            </Button>
          </div>
        )}

        {/* phones: one card per order with one-tap actions */}
        <div className="md:hidden divide-y divide-slate-100">
          {!data ? (
            <Spinner />
          ) : rows.length === 0 ? (
            <Empty>لا توجد نتائج</Empty>
          ) : (
            rows.map((r) => <OrderCard key={r.id} r={r} onOpen={() => setOpenId(r.id)} onStatus={(s) => setRowStatus(r.id, s)} onShip={() => setShipFor([r.id])} />)
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs">
              <tr className="[&>th]:px-3 [&>th]:py-2.5 [&>th]:text-right [&>th]:font-bold [&>th]:whitespace-nowrap">
                <th className="w-8">
                  <input
                    type="checkbox"
                    checked={allChecked}
                    onChange={() => setSelected(allChecked ? new Set() : new Set(rows.map((r) => r.id)))}
                  />
                </th>
                <th>طلب</th>
                <th>التاريخ</th>
                <th>العميل</th>
                <th>رقم الهاتف</th>
                <th>المنتج</th>
                <th>الإجمالي</th>
                <th>تأكيد</th>
                <th>توصيل</th>
              </tr>
            </thead>
            <tbody>
              {!data ? (
                <tr><td colSpan={9}><Spinner /></td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={9}><Empty>لا توجد نتائج</Empty></td></tr>
              ) : (
                rows.map((r) => (
                  <tr
                    key={r.id}
                    className={cx("border-t border-slate-100 hover:bg-slate-50 cursor-pointer [&>td]:px-3 [&>td]:py-2.5 align-top", selected.has(r.id) && "bg-amber-50/60")}
                    onClick={() => setOpenId(r.id)}
                  >
                    <td onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selected.has(r.id)}
                        onChange={() => {
                          const n = new Set(selected);
                          if (n.has(r.id)) n.delete(r.id);
                          else n.add(r.id);
                          setSelected(n);
                        }}
                      />
                    </td>
                    <td className="font-bold num text-right">#{r.id}</td>
                    <td className="text-xs text-slate-500 whitespace-nowrap">{formatDate(r.createdAt)}</td>
                    <td>
                      <div className="font-bold whitespace-nowrap">{r.customerName}</div>
                      <div className="text-xs text-slate-500 whitespace-nowrap">
                        {r.wilayaCode} - {r.wilayaName}
                        {r.communeName ? ` / ${r.communeName}` : ""} · {r.deliveryType === "desk" ? "مكتب" : "منزل"}
                      </div>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-1.5">
                        <a href={`tel:${r.phone}`} className="num font-semibold hover:underline">{r.phone}</a>
                        <a href={waLink(r.phone)} target="_blank" rel="noreferrer" className="rounded bg-green-100 px-1.5 text-[11px] font-bold text-green-700">WA</a>
                      </div>
                      {r.callAttempts > 0 && <div className="text-[11px] text-sky-700">محاولات الاتصال: {r.callAttempts}</div>}
                      <RiskBadge score={r.riskScore} reasons={r.riskReasons} />
                    </td>
                    <td className="max-w-40 truncate text-xs">{r.products}</td>
                    <td className="font-bold whitespace-nowrap">{dzd(r.total)}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <StatusMenu s={r.status} onPick={(s) => setRowStatus(r.id, s)} />
                    </td>
                    <td onClick={(e) => e.stopPropagation()} className="whitespace-nowrap">
                      {r.carrier ? (
                        <div className="text-xs">
                          <div className="font-bold">{CARRIERS.find((c) => c.id === r.carrier)?.name ?? r.carrier}</div>
                          {r.trackingNumber && <div className="num text-slate-500">{r.trackingNumber}</div>}
                          {r.carrierStatus && <div className="max-w-36 truncate text-[11px] text-brand" title={r.carrierStatus}>{r.carrierStatus}</div>}
                        </div>
                      ) : r.status === "confirmed" ? (
                        <Button size="sm" onClick={() => setShipFor([r.id])}>إرسال</Button>
                      ) : (
                        <span className="text-xs text-slate-400" title="يجب تأكيد الطلب أولا">— بانتظار التأكيد</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2 text-xs text-slate-500">
          <span>{selected.size} من {data?.total ?? 0} صف (صفوف) محددة.</span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>السابق</Button>
            <span className="num">{page} / {Math.max(pages, 1)}</span>
            <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>التالي</Button>
          </div>
        </div>
      </Card>

      {openId != null && (
        <OrderDrawer
          id={openId}
          wilayas={wilayas}
          onClose={() => setOpenId(null)}
          onChanged={load}
          onShip={(id) => setShipFor([id])}
        />
      )}
      <ShipModal
        ids={shipFor}
        onClose={() => setShipFor(null)}
        onDone={() => {
          setShipFor(null);
          setSelected(new Set());
          load();
        }}
      />
      <NewOrderModal open={newOpen} wilayas={wilayas} onClose={() => setNewOpen(false)} onCreated={() => { setNewOpen(false); setStatus("pending"); load(); }} />
    </div>
  );
}

export function StatusMenu({ s, onPick }: { s: OrderStatus; onPick: (s: OrderStatus) => void }) {
  // The menu is rendered in a portal with fixed positioning so the table's
  // scroll container can't clip it (it used to open inside a 1-row-high box).
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  const options = TRANSITIONS[s];
  const close = useCallback(() => setPos(null), []);
  useEffect(() => {
    if (!pos) return;
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [pos, close]);

  function toggle(e: React.MouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (!options.length) return;
    if (pos) return close();
    const r = e.currentTarget.getBoundingClientRect();
    const menuH = options.length * 36 + 10;
    const up = r.bottom + menuH > window.innerHeight - 8 && r.top > menuH;
    const width = 176;
    const left = Math.min(Math.max(8, r.right - width), window.innerWidth - width - 8);
    setPos({ top: up ? r.top - menuH - 4 : r.bottom + 4, left, up });
  }

  return (
    <div className="inline-block">
      <button onClick={toggle} className="flex items-center gap-1">
        <StatusBadge s={s} />
        {options.length > 0 && <span className="text-[10px] text-slate-400">▾</span>}
      </button>
      {pos &&
        createPortal(
          <>
            <div className="fixed inset-0 z-[60]" onClick={close} />
            <div style={{ top: pos.top, left: pos.left }} className="fixed z-[61] w-44 rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
              {options.map((o) => (
                <button
                  key={o}
                  onClick={() => {
                    close();
                    onPick(o);
                  }}
                  className="flex h-9 w-full items-center gap-2 rounded-lg px-2 text-right text-sm hover:bg-slate-100"
                >
                  {STATUS_LABELS[o]}
                </button>
              ))}
            </div>
          </>,
          document.body,
        )}
    </div>
  );
}

function ShipModal({ ids, onClose, onDone }: { ids: number[] | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [carrier, setCarrier] = useState<string>("");
  const [tracking, setTracking] = useState("");
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState<string[] | null>(null);
  useEffect(() => {
    if (!ids || connected) return;
    api<{ carriers: Record<string, { enabled: boolean }> }>("/admin/integrations")
      .then((r) => {
        const on = Object.entries(r.carriers).filter(([, v]) => v.enabled).map(([k]) => k);
        setConnected(on);
        setCarrier((c) => c || on[0] || "yalidine");
      })
      .catch(() => setConnected([]));
  }, [ids, connected]);
  if (!ids) return null;
  const viaApi = !!connected?.includes(carrier) && !tracking;
  const single = ids.length === 1;
  return (
    <Modal open title={single ? `إرسال الطلب #${ids[0]} لشركة الشحن` : `إرسال ${ids.length} طلبات لشركة الشحن`} onClose={onClose}>
      <div className="space-y-3">
        <p className="text-xs text-slate-500">الطلبات المؤكدة فقط يمكن إرسالها.</p>
        <Select value={carrier} onChange={(e) => setCarrier(e.target.value)}>
          {CARRIERS.map((c) => <option key={c.id} value={c.id}>{c.name}{connected?.includes(c.id) ? " ✓ مربوطة" : ""}</option>)}
        </Select>
        <p className={cx("rounded-lg px-3 py-2 text-xs", viaApi ? "bg-emerald-50 text-emerald-800" : "bg-slate-50 text-slate-600")}>
          {viaApi
            ? "سيتم إنشاء الطرد مباشرة في حساب شركة الشحن وحفظ رقم التتبع، ثم تتبعه تلقائيا حتى التسليم."
            : "هذه الشركة غير مربوطة: سيتم تسجيل الإرسال فقط. اربطها من صفحة «شركات الشحن» لإنشاء الطرود تلقائيا."}
        </p>
        {single && <Input placeholder="رقم التتبع (اختياري)" value={tracking} onChange={(e) => setTracking(e.target.value)} dir="ltr" />}
        <Button
          className="w-full"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              if (single) {
                await api(`/admin/orders/${ids[0]}/ship`, { method: "POST", json: { carrier, trackingNumber: tracking || undefined } });
                toast("تم الإرسال");
              } else {
                const r = await api<{ ok: number; failed: number; results: { id: number; ok: boolean; error?: string }[] }>("/admin/orders/bulk", { method: "POST", json: { action: "ship", ids, carrier } });
                const firstErr = r.results.find((x) => !x.ok);
                toast(`تم إرسال ${r.ok}${r.failed ? `، فشل ${r.failed} (#${firstErr?.id}: ${firstErr?.error})` : ""}`, r.failed ? "err" : "ok");
              }
              setTracking("");
              onDone();
            } catch (e) {
              toast(e instanceof Error ? e.message : "خطأ", "err");
            } finally {
              setBusy(false);
            }
          }}
        >
          إرسال
        </Button>
      </div>
    </Modal>
  );
}

export { ORDER_STATUSES };

/** Coloured summary card for one status: gradient per status, lift on hover, ripple and pop on click. */
function StatusTile({ s, active, count, onPick }: { s: OrderStatus; active: boolean; count?: number; onPick: () => void }) {
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number }[]>([]);
  const [pop, setPop] = useState(0);
  const c = STATUS_TILE[s];
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const id = Date.now();
        // keyboard clicks report 0,0: ripple from the centre then
        const x = e.clientX ? e.clientX - r.left : r.width / 2;
        const y = e.clientY ? e.clientY - r.top : r.height / 2;
        setRipples((v) => [...v, { id, x, y }]);
        setTimeout(() => setRipples((v) => v.filter((p) => p.id !== id)), 650);
        setPop((n) => n + 1);
        onPick();
      }}
      // alternate two identical animations so every click replays the pop
      className={cx("status-tile", pop > 0 && (pop % 2 ? "tile-pop" : "tile-pop-b"))}
      style={{ "--tile-a": c.from, "--tile-b": c.to } as React.CSSProperties}
    >
      {ripples.map((p) => (
        <span key={p.id} className="tile-ripple" style={{ left: p.x, top: p.y }} />
      ))}
      <div className="flex items-center gap-1.5">
        <span className="tile-dot" />
        <span className="tile-label text-[11px] font-bold leading-tight">{STATUS_LABELS[s]}</span>
      </div>
      <div className="tile-count mt-1 text-xl font-extrabold num">{count ?? "–"}</div>
    </button>
  );
}

/** Order as a card for the phone app: call / WhatsApp / confirm / cancel in one tap. */
function OrderCard({ r, onOpen, onStatus, onShip }: { r: OrderRow; onOpen: () => void; onStatus: (s: OrderStatus) => void; onShip: () => void }) {
  const waiting = r.status === "pending" || r.status === "callback";
  const btn = "flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold active:scale-[.97] transition";
  return (
    <div className="p-3.5" onClick={onOpen}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-ink truncate">{r.customerName}</span>
            <span className="text-xs text-slate-400 num">#{r.id}</span>
          </div>
          <div className="text-xs text-slate-500">
            {r.wilayaName}
            {r.communeName ? ` / ${r.communeName}` : ""} · {r.deliveryType === "desk" ? "مكتب" : "منزل"} · {formatDate(r.createdAt)}
          </div>
        </div>
        <StatusBadge s={r.status} />
      </div>
      <div className="mt-2 flex items-end justify-between gap-3">
        <div className="min-w-0 text-[13px] text-slate-600 line-clamp-2">{r.products}</div>
        <div className="shrink-0 text-lg font-black text-ink">{dzd(r.total)}</div>
      </div>
      <RiskBadge score={r.riskScore} reasons={r.riskReasons} />
      {r.callAttempts > 0 && <div className="mt-1 text-[11px] text-sky-700">محاولات الاتصال: {r.callAttempts}</div>}
      <div className="mt-3 flex gap-2" onClick={(e) => e.stopPropagation()}>
        <a href={`tel:${r.phone}`} className={cx(btn, "bg-brand text-white")}>
          <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" /></svg>
          اتصال
        </a>
        <a href={waLink(r.phone)} target="_blank" rel="noreferrer" className={cx(btn, "bg-[#25d366] text-white")}>واتساب</a>
      </div>
      {waiting && (
        <div className="mt-2 flex gap-2" onClick={(e) => e.stopPropagation()}>
          <button type="button" onClick={() => onStatus("confirmed")} className={cx(btn, "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200")}>✓ تأكيد</button>
          <button type="button" onClick={() => onStatus("callback")} className={cx(btn, "bg-sky-50 text-sky-700 ring-1 ring-sky-200")}>↻ لم يرد</button>
          <button type="button" onClick={() => onStatus("cancelled")} className={cx(btn, "bg-rose-50 text-rose-700 ring-1 ring-rose-200")}>✕ إلغاء</button>
        </div>
      )}
      {r.status === "confirmed" && !r.carrier && (
        <div className="mt-2" onClick={(e) => e.stopPropagation()}>
          <button type="button" onClick={onShip} className={cx(btn, "w-full bg-ink text-white")}>إرسال لشركة الشحن</button>
        </div>
      )}
    </div>
  );
}
