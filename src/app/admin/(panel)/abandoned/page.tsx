"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/components/admin/api";
import { Button, Card, Empty, PageHeader, Spinner, Toggle, useToast } from "@/components/admin/ui";
import { waLink } from "@/components/admin/OrdersPanel";
import { formatDate } from "@/lib/format";

type Row = { id: number; customerName: string | null; phone: string; wilayaName: string | null; address: string | null; productName: string | null; quantity: number; contacted: boolean; updatedAt: string };

export default function Abandoned() {
  const toast = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [showContacted, setShowContacted] = useState(false);
  const load = useCallback(() => api<{ items: Row[] }>(`/admin/abandoned-carts?includeContacted=${showContacted}`).then((r) => setRows(r.items)), [showContacted]);
  useEffect(() => {
    load();
  }, [load]);

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn();
      toast(msg);
      load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
    }
  };

  return (
    <div>
      <PageHeader title="السلال المتروكة" subtitle="زبائن كتبوا رقم الهاتف ولم يكملوا الطلب (بعد 15 دقيقة). اتصل بهم وحوّلهم إلى طلبات." actions={<Toggle checked={showContacted} onChange={setShowContacted} label="إظهار من تم الاتصال بهم" />} />
      <Card>
        {!rows ? <Spinner /> : rows.length === 0 ? <Empty>لا توجد سلال متروكة</Empty> : (
          <div className="divide-y divide-slate-100">
            {rows.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                <div className="min-w-40 flex-1">
                  <div className="font-bold">{r.customerName || "بدون اسم"} {r.contacted && <span className="text-xs text-emerald-600">· تم الاتصال</span>}</div>
                  <div className="text-xs text-slate-500">{r.productName} ×{r.quantity} · {r.wilayaName ?? "بدون ولاية"} · {formatDate(r.updatedAt)}</div>
                </div>
                <a href={`tel:${r.phone}`} className="num font-bold">{r.phone}</a>
                <a href={waLink(r.phone)} target="_blank" rel="noreferrer" className="rounded bg-green-100 px-2 py-1 text-xs font-bold text-green-700">واتساب</a>
                <Button size="sm" variant="secondary" onClick={() => act(() => api(`/admin/abandoned-carts/${r.id}`, { method: "PATCH", json: { contacted: !r.contacted } }), "تم")}>{r.contacted ? "إلغاء التعليم" : "تم الاتصال"}</Button>
                <Button size="sm" variant="success" onClick={() => act(() => api(`/admin/abandoned-carts/${r.id}/convert`, { method: "POST" }), "تم إنشاء طلب قيد الانتظار")}>تحويل لطلب</Button>
                <Button size="sm" variant="ghost" onClick={() => confirm("حذف؟") && act(() => api(`/admin/abandoned-carts/${r.id}`, { method: "DELETE" }), "تم الحذف")}>حذف</Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
