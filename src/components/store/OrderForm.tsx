"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { dzd, normalizePhone, PHONE_RE } from "@/lib/format";
import { BagIcon } from "./StickyOrderBar";

type Offer = { qty: number; price: number; label?: string };
export type FormProduct = {
  id: number;
  name: string;
  price: number;
  offers: Offer[];
  freeShipping: boolean;
  inStock: boolean;
};
export type FormWilaya = { code: number; nameAr: string; homePrice: number; deskPrice: number | null };
type Commune = { id: number; nameAr: string; homePrice: number | null };

function priceFor(unit: number, offers: Offer[], qty: number) {
  const o = offers.find((x) => x.qty === qty);
  return o ? o.price : unit * qty;
}

const inputBase =
  "w-full rounded-xl border border-stone-300 bg-white py-3 ps-14 pe-3 text-[15px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/30 transition";

function Field({ label, required, icon, error, children }: { label: string; required?: boolean; icon: React.ReactNode; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-bold text-blue-950">
        {label} {required && <span className="text-red-600">*</span>}
      </span>
      <span className="relative block">
        <span className="pointer-events-none absolute inset-y-1.5 start-1.5 flex w-10 items-center justify-center rounded-lg bg-stone-100 text-stone-600">
          {icon}
        </span>
        {children}
      </span>
      {error && <span className="mt-1 block text-xs font-semibold text-red-600">{error}</span>}
    </label>
  );
}

const I = {
  user: <svg viewBox="0 0 24 24" className="size-4" fill="currentColor"><path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0 2c-5 0-9 2.5-9 5.5V22h18v-2.5c0-3-4-5.5-9-5.5Z" /></svg>,
  phone: <svg viewBox="0 0 24 24" className="size-4" fill="currentColor"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1l-2.3 2.2Z" /></svg>,
  sign: <svg viewBox="0 0 24 24" className="size-4" fill="currentColor"><path d="M11 2h2v3h6l2 3-2 3h-6v2h4l2 3-2 3h-4v3h-2v-3H5l-2-3 2-3h6v-2H5L3 8l2-3h6V2Z" /></svg>,
  pin: <svg viewBox="0 0 24 24" className="size-4" fill="currentColor"><path d="M12 2a7 7 0 0 0-7 7c0 5.3 7 13 7 13s7-7.7 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" /></svg>,
  home: <svg viewBox="0 0 24 24" className="size-4" fill="currentColor"><path d="M12 3 2 12h3v8h6v-6h2v6h6v-8h3L12 3Z" /></svg>,
};

function useDraftToken() {
  const [token] = useState(() => {
    if (typeof window === "undefined") return "";
    const k = "checkout_draft_token";
    let v = localStorage.getItem(k);
    if (!v) {
      v = crypto.randomUUID();
      localStorage.setItem(k, v);
    }
    return v;
  });
  return token;
}

export function OrderForm({
  product,
  wilayas,
  landingPageId,
  askCommune = true,
  allowDesk = true,
  title = "استمارة الطلب",
  formId = "order-form",
}: {
  product: FormProduct;
  wilayas: FormWilaya[];
  landingPageId?: number;
  askCommune?: boolean;
  allowDesk?: boolean;
  title?: string;
  formId?: string;
}) {
  const router = useRouter();
  const draftToken = useDraftToken();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [wilayaCode, setWilayaCode] = useState<number | "">("");
  const [communeId, setCommuneId] = useState<number | "">("");
  const [address, setAddress] = useState("");
  const [deliveryChoice, setDelivery] = useState<"home" | "desk">("home");
  const [qty, setQty] = useState(product.offers[0]?.qty ?? 1);
  const [communesData, setCommunesData] = useState<{ code: number; items: Commune[] } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const wilaya = wilayas.find((w) => w.code === wilayaCode);
  const communes = communesData && communesData.code === wilayaCode ? communesData.items : [];
  const loadingCommunes = !!wilayaCode && askCommune && communesData?.code !== wilayaCode;
  const commune = communes.find((c) => c.id === communeId);
  const deskOk = allowDesk && wilaya?.deskPrice != null;
  const delivery: "home" | "desk" = deskOk ? deliveryChoice : "home";

  useEffect(() => {
    if (!wilayaCode || !askCommune) return;
    let cancelled = false;
    fetch(`/api/v1/locations/wilayas/${wilayaCode}/communes`)
      .then((r) => r.json())
      .then((d) => !cancelled && setCommunesData({ code: wilayaCode, items: d.items ?? [] }))
      .catch(() => !cancelled && setCommunesData({ code: wilayaCode, items: [] }));
    return () => {
      cancelled = true;
    };
  }, [wilayaCode, askCommune]);

  const subtotal = priceFor(product.price, product.offers, qty);
  const shipping = useMemo(() => {
    if (product.freeShipping) return 0;
    if (!wilaya) return null;
    if (delivery === "desk") return wilaya.deskPrice;
    return commune?.homePrice ?? wilaya.homePrice;
  }, [product.freeShipping, wilaya, commune, delivery]);
  const total = shipping == null ? null : subtotal + shipping;

  // Abandoned cart: save the partly filled form once the phone looks valid.
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const p = normalizePhone(phone);
    if (!draftToken || !PHONE_RE.test(p)) return;
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(() => {
      fetch("/api/v1/checkout/drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          token: draftToken,
          productId: product.id,
          quantity: qty,
          customerName: name || null,
          phone: p,
          wilayaCode: wilayaCode || null,
          communeId: communeId || null,
          address: address || null,
          landingPageId: landingPageId ?? null,
        }),
      }).catch(() => {});
    }, 1200);
  }, [draftToken, phone, name, wilayaCode, communeId, address, qty, product.id, landingPageId]);

  function validate() {
    const e: Record<string, string> = {};
    if (name.trim().length < 2) e.name = "يرجى إدخال الاسم الكامل";
    if (!PHONE_RE.test(normalizePhone(phone))) e.phone = "رقم الهاتف غير صحيح (مثال: 0550123456)";
    if (!wilayaCode) e.wilaya = "يرجى اختيار الولاية";
    if (askCommune && wilayaCode && communes.length > 0 && !communeId) e.commune = "يرجى اختيار البلدية";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setServerError(null);
    if (!validate()) return;
    setSubmitting(true);
    try {
      const params = new URLSearchParams(window.location.search);
      const res = await fetch("/api/v1/checkout/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          quantity: qty,
          customerName: name.trim(),
          phone,
          wilayaCode,
          communeId: communeId || null,
          address: address.trim() || null,
          deliveryType: delivery,
          landingPageId: landingPageId ?? null,
          source: params.get("utm_source") ?? params.get("src") ?? null,
          draftToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setServerError(data?.error?.details?.[0]?.message ?? data?.error?.message ?? "تعذر إرسال الطلب");
        return;
      }
      localStorage.removeItem("checkout_draft_token");
      sessionStorage.setItem(
        "last_order",
        JSON.stringify({ id: data.orderId, total: data.total, product: product.name, qty, productId: product.id }),
      );
      router.push(`/thank-you?order=${data.orderId}`);
    } catch {
      setServerError("تعذر الاتصال، تحقق من الإنترنت وحاول مجددا");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form id={formId} onSubmit={submit} noValidate className="scroll-mt-24 rounded-3xl bg-white p-4 sm:p-6 shadow-[0_8px_30px_rgba(0,0,0,0.08)] border border-stone-200">
      <h2 className="text-center text-xl font-extrabold mb-5">{title}</h2>

      {product.offers.length > 1 && (
        <div className="mb-5 grid gap-2">
          {product.offers.map((o) => {
            const active = o.qty === qty;
            const full = product.price * o.qty;
            return (
              <button
                type="button"
                key={o.qty}
                onClick={() => setQty(o.qty)}
                className={`flex items-center justify-between rounded-2xl border-2 px-4 py-3 text-right transition ${active ? "border-brand bg-brand/10" : "border-stone-200 hover:border-stone-300"}`}
              >
                <span className="flex items-center gap-3">
                  <span className={`size-5 rounded-full border-2 grid place-items-center ${active ? "border-brand" : "border-stone-300"}`}>
                    {active && <span className="size-2.5 rounded-full bg-brand" />}
                  </span>
                  <span className="font-bold">{o.label ?? `${o.qty} قطع`}</span>
                </span>
                <span className="text-left">
                  <span className="block font-extrabold">{dzd(o.price)}</span>
                  {full > o.price && <span className="block text-xs text-stone-400 line-through">{dzd(full)}</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="space-y-4">
        <Field label="الإسم" required icon={I.user} error={errors.name}>
          <input className={inputBase} placeholder="الإسم" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="الهاتف" required icon={I.phone} error={errors.phone}>
          <input
            className={`${inputBase} text-right`}
            placeholder="الهاتف"
            inputMode="tel"
            autoComplete="tel"
            dir="ltr"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </Field>
        <Field label="الولاية" required icon={I.sign} error={errors.wilaya}>
          <select
            className={`${inputBase} appearance-none`}
            value={wilayaCode}
            onChange={(e) => {
              setWilayaCode(e.target.value ? Number(e.target.value) : "");
              setCommuneId("");
            }}
          >
            <option value="">الولاية</option>
            {wilayas.map((w) => (
              <option key={w.code} value={w.code}>
                {String(w.code).padStart(2, "0")} - {w.nameAr}
              </option>
            ))}
          </select>
        </Field>
        {askCommune && (
          <Field label="البلدية" required icon={I.home} error={errors.commune}>
            <select
              className={`${inputBase} appearance-none disabled:bg-stone-50`}
              value={communeId}
              disabled={!wilayaCode || loadingCommunes}
              onChange={(e) => setCommuneId(e.target.value ? Number(e.target.value) : "")}
            >
              <option value="">{loadingCommunes ? "جار التحميل..." : wilayaCode ? "البلدية" : "اختر الولاية أولا"}</option>
              {communes.map((c) => (
                <option key={c.id} value={c.id}>{c.nameAr}</option>
              ))}
            </select>
          </Field>
        )}
        <Field label="العنوان" icon={I.pin}>
          <input className={inputBase} placeholder="العنوان" autoComplete="street-address" value={address} onChange={(e) => setAddress(e.target.value)} />
        </Field>

        {deskOk && (
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["home", "توصيل للمنزل", wilaya ? (commune?.homePrice ?? wilaya.homePrice) : null],
                ["desk", "التوصيل للمكتب", wilaya?.deskPrice ?? null],
              ] as const
            ).map(([k, label, price]) => (
              <button
                type="button"
                key={k}
                onClick={() => setDelivery(k)}
                className={`rounded-xl border-2 px-3 py-2.5 text-sm font-bold transition ${delivery === k ? "border-brand bg-brand/10" : "border-stone-200"}`}
              >
                {label}
                {price != null && !product.freeShipping && <span className="block text-xs font-semibold text-stone-500">{dzd(price)}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-5 rounded-2xl bg-stone-100 p-4 text-[15px]">
        <div className="flex justify-between py-1">
          <span className="flex items-center gap-2 font-semibold">🛒 سعر المنتج</span>
          <span className="font-bold">{dzd(subtotal)}</span>
        </div>
        <div className="flex justify-between py-1">
          <span className="flex items-center gap-2 font-semibold">🚚 سعر التوصيل</span>
          <span className="font-bold">{product.freeShipping ? "مجاني" : dzd(shipping)}</span>
        </div>
        <div className="my-2 border-t-2 border-stone-300" />
        <div className="flex justify-between py-1 text-lg">
          <span className="font-extrabold">🧾 المجموع</span>
          <span className="font-extrabold">{dzd(total)}</span>
        </div>
      </div>

      <div className="mt-4 flex items-stretch rounded-xl border border-stone-300 overflow-hidden bg-white">
        <button type="button" aria-label="زيادة" className="w-14 text-2xl font-bold hover:bg-stone-50" onClick={() => setQty((q) => Math.min(q + 1, 50))}>+</button>
        <div className="flex-1 grid place-items-center text-lg font-bold border-x border-stone-300 py-2.5 num">{qty}</div>
        <button type="button" aria-label="إنقاص" className="w-14 text-2xl font-bold hover:bg-stone-50" onClick={() => setQty((q) => Math.max(q - 1, 1))}>−</button>
      </div>

      {serverError && <div className="mt-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold p-3">{serverError}</div>}

      <button
        type="submit"
        disabled={submitting || !product.inStock}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-brand py-4 text-lg font-extrabold text-white shadow-lg shadow-brand/30 transition hover:brightness-105 active:scale-[.99] disabled:opacity-60"
      >
        {submitting ? (
          <span className="size-5 rounded-full border-2 border-white border-t-transparent animate-spin" />
        ) : (
          <BagIcon />
        )}
        {product.inStock ? (submitting ? "جار إرسال الطلب..." : "إشتري الآن") : "نفدت الكمية"}
      </button>
      <p className="mt-3 text-center text-xs text-stone-500">الدفع عند الاستلام. سنتصل بك لتأكيد الطلب قبل الإرسال.</p>
    </form>
  );
}
