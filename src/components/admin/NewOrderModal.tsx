"use client";
import { useEffect, useState } from "react";
import { api } from "./api";
import { Button, Input, Label, Modal, Select, Textarea, useToast } from "./ui";
import { useCommunes } from "./useCommunes";
import type { WilayaOpt } from "./OrdersPanel";

type P = { id: number; name: string; price: number };

export function NewOrderModal({ open, wilayas, onClose, onCreated }: { open: boolean; wilayas: WilayaOpt[]; onClose: () => void; onCreated: () => void }) {
  const toast = useToast();
  const [products, setProducts] = useState<P[]>([]);
  const [f, setF] = useState({ productId: "", quantity: 1, customerName: "", phone: "", wilayaCode: "", communeId: "", address: "", deliveryType: "home", note: "" });
  const [busy, setBusy] = useState(false);
  const communes = useCommunes(f.wilayaCode ? Number(f.wilayaCode) : "");

  useEffect(() => {
    if (open && !products.length) api<{ items: P[] }>("/admin/products?limit=200").then((r) => setProducts(r.items));
  }, [open, products.length]);

  return (
    <Modal open={open} onClose={onClose} title="طلب جديد" wide>
      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await api("/admin/orders", {
              method: "POST",
              json: {
                productId: Number(f.productId),
                quantity: f.quantity,
                customerName: f.customerName,
                phone: f.phone,
                wilayaCode: Number(f.wilayaCode),
                communeId: f.communeId ? Number(f.communeId) : null,
                address: f.address || null,
                deliveryType: f.deliveryType,
                note: f.note || null,
              },
            });
            toast("تم إنشاء الطلب");
            setF({ ...f, customerName: "", phone: "", address: "", note: "" });
            onCreated();
          } catch (err) {
            toast(err instanceof Error ? err.message : "خطأ", "err");
          } finally {
            setBusy(false);
          }
        }}
      >
        <Label label="المنتج" className="col-span-2">
          <Select required value={f.productId} onChange={(e) => setF({ ...f, productId: e.target.value })}>
            <option value="">اختر المنتج</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name} — {p.price} د.ج</option>)}
          </Select>
        </Label>
        <Label label="الكمية"><Input type="number" min={1} value={f.quantity} onChange={(e) => setF({ ...f, quantity: Number(e.target.value) })} /></Label>
        <Label label="نوع التوصيل">
          <Select value={f.deliveryType} onChange={(e) => setF({ ...f, deliveryType: e.target.value })}>
            <option value="home">للمنزل</option>
            <option value="desk">للمكتب</option>
          </Select>
        </Label>
        <Label label="الاسم"><Input required value={f.customerName} onChange={(e) => setF({ ...f, customerName: e.target.value })} /></Label>
        <Label label="الهاتف"><Input required dir="ltr" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Label>
        <Label label="الولاية">
          <Select required value={f.wilayaCode} onChange={(e) => setF({ ...f, wilayaCode: e.target.value, communeId: "" })}>
            <option value="">اختر</option>
            {wilayas.map((w) => <option key={w.code} value={w.code}>{w.code} - {w.nameAr}</option>)}
          </Select>
        </Label>
        <Label label="البلدية">
          <Select value={f.communeId} onChange={(e) => setF({ ...f, communeId: e.target.value })}>
            <option value="">—</option>
            {communes.map((c) => <option key={c.id} value={c.id}>{c.nameAr}</option>)}
          </Select>
        </Label>
        <Label label="العنوان" className="col-span-2"><Input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Label>
        <Label label="ملاحظة" className="col-span-2"><Textarea value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Label>
        <Button className="col-span-2" loading={busy}>إنشاء الطلب</Button>
      </form>
    </Modal>
  );
}
