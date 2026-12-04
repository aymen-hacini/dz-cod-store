import { CARRIERS } from "@/lib/status";
import Link from "next/link";
import { getStats } from "@/server/services/stats";
import { statusCounts } from "@/server/services/orders";
import { dzd } from "@/lib/format";

export const metadata = { title: "الرئيسية" };

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-4">
      <div className="text-xs font-bold text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-extrabold">{value}</div>
      {hint && <div className="text-xs text-slate-400 mt-0.5">{hint}</div>}
    </div>
  );
}

const pct = (n: number) => `${Math.round(n * 100)}%`;
const daysAgo = (d: number) => new Date(Date.now() - d * 86400_000);

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const days = Number((await searchParams).days ?? 30);
  const from = daysAgo(days);
  const [s, counts] = await Promise.all([getStats(from), statusCounts()]);
  const max = Math.max(1, ...s.daily.map((d) => d.orders));
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-extrabold">الرئيسية</h1>
        <div className="flex gap-1 rounded-xl bg-white border border-slate-200 p-1 text-sm">
          {[7, 30, 90].map((d) => (
            <Link key={d} href={`?days=${d}`} className={`rounded-lg px-3 py-1 font-bold ${d === days ? "bg-brand text-white" : ""}`}>{d} يوم</Link>
          ))}
        </div>
      </div>

      {counts.pending + counts.callback > 0 && (
        <Link href="/admin/orders" className="block rounded-2xl bg-amber-50 border border-amber-200 p-4 font-bold text-amber-900">
          لديك {counts.pending} طلب قيد الانتظار و {counts.callback} لإعادة الاتصال ← اذهب للتأكيد
        </Link>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="الطلبات" value={s.totals.orders} />
        <Stat label="نسبة التأكيد" value={pct(s.totals.confirmationRate)} hint={`${s.totals.confirmed} مؤكد`} />
        <Stat label="نسبة التوصيل" value={pct(s.totals.deliveryRate)} hint={`${s.totals.delivered} موصل · ${s.totals.returned} مسترجع`} />
        <Stat label="المداخيل (موصلة)" value={dzd(s.totals.revenue)} hint={`قيد التوصيل: ${dzd(s.totals.pipeline)}`} />
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-4">
        <h2 className="font-extrabold mb-4">الطلبات اليومية</h2>
        {s.daily.length === 0 ? (
          <p className="text-sm text-slate-400 py-8 text-center">لا توجد طلبات في هذه الفترة</p>
        ) : (
          <div className="flex items-end gap-1 h-40 overflow-x-auto" dir="ltr">
            {s.daily.map((d) => (
              <div key={d.day} className="flex flex-col items-center gap-1 min-w-6 max-w-12 flex-1" title={`${d.day}: ${d.orders} طلب، ${d.confirmed} مؤكد`}>
                <div className="w-full flex flex-col justify-end h-32 rounded bg-slate-50">
                  <div className="w-full rounded-t bg-slate-300" style={{ height: `${((d.orders - d.confirmed) / max) * 100}%` }} />
                  <div className="w-full bg-emerald-500" style={{ height: `${(d.confirmed / max) * 100}%` }} />
                </div>
                <span className="text-[10px] text-slate-400">{d.day.slice(8)}</span>
              </div>
            ))}
          </div>
        )}
        <div className="mt-2 flex gap-4 text-xs text-slate-500">
          <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-emerald-500" /> مؤكد</span>
          <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-slate-300" /> غير مؤكد</span>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <h2 className="font-extrabold mb-3">أفضل المنتجات</h2>
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500"><tr><th className="text-right py-1">المنتج</th><th>طلبات</th><th>مؤكد</th><th>قطع</th></tr></thead>
            <tbody>
              {s.topProducts.map((p) => (
                <tr key={`${p.productId}-${p.name}`} className="border-t border-slate-100 text-center"><td className="text-right py-1.5">{p.name}</td><td>{p.orders}</td><td>{p.confirmed}</td><td>{p.quantity}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <h2 className="font-extrabold mb-3">أكثر الولايات طلبا</h2>
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500"><tr><th className="text-right py-1">الولاية</th><th>طلبات</th><th>موصل</th></tr></thead>
            <tbody>
              {s.topWilayas.map((w) => (
                <tr key={w.code} className="border-t border-slate-100 text-center"><td className="text-right py-1.5">{w.code} - {w.name}</td><td>{w.orders}</td><td>{w.delivered}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <h2 className="font-extrabold mb-3">أداء شركات الشحن</h2>
          {s.byCarrier.length ? (
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-500"><tr><th className="text-right py-1">الشركة</th><th>أرسل</th><th>في الطريق</th><th>موصل</th><th>مسترجع</th><th>نسبة التوصيل</th></tr></thead>
              <tbody>
                {s.byCarrier.map((c) => {
                  const done = c.delivered + c.returned;
                  return (
                    <tr key={c.carrier ?? "-"} className="border-t border-slate-100 text-center">
                      <td className="text-right py-1.5">{CARRIERS.find((x) => x.id === c.carrier)?.name ?? c.carrier}</td>
                      <td>{c.shipped}</td><td>{c.inTransit}</td><td>{c.delivered}</td><td>{c.returned}</td>
                      <td className="font-bold">{done ? `${Math.round((c.delivered / done) * 100)}%` : "-"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-slate-500">لم يتم إرسال طلبات بعد.</p>
          )}
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <h2 className="font-extrabold mb-3">مصادر الطلبات</h2>
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500"><tr><th className="text-right py-1">المصدر</th><th>طلبات</th><th>مؤكد</th><th>موصل</th></tr></thead>
            <tbody>
              {s.bySource.map((r) => (
                <tr key={r.source} className="border-t border-slate-100 text-center"><td className="text-right py-1.5" dir="auto">{r.source}</td><td>{r.orders}</td><td>{r.confirmed}</td><td>{r.delivered}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-slate-400">المصدر يأتي من utm_source في رابط الإعلان، أو من صفحة الهبوط.</p>
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-4 text-sm">
        السلال المتروكة: <b>{s.abandoned.total}</b> · تم استرجاع <b>{s.abandoned.recovered}</b>{" "}
        <Link href="/admin/abandoned" className="underline text-slate-500">عرض</Link>
      </div>
    </div>
  );
}
