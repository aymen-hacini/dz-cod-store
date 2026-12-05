"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { dzd, normalizePhone, PHONE_RE } from "@/lib/format";
import { BagIcon } from "./StickyOrderBar";
import { track } from "@/lib/track";

type Offer = { qty: number; price: number; label?: string; best?: boolean; freeDesk?: boolean };
export type FormProduct = {
  id: number;
  name: string;
  price: number;
  offers: Offer[];
  freeShipping: boolean;
  inStock: boolean;
};
export type FormWilaya = { code: number; nameAr: string; homePrice: number; deskPrice: number | null };
type Commune = { id: number; nameAr: string; homePrice: number | null; desk?: boolean };

function priceFor(unit: number, offers: Offer[], qty: number) {
  const o = offers.find((x) => x.qty === qty);
  return o ? o.price : unit * qty;
}

const inputBase =
  "w-full rounded-2xl border border-slate-200 bg-slate-50/60 py-3.5 pr-12 pl-3 text-[15px] text-ink outline-none placeholder:text-slate-400 focus:border-brand focus:bg-white focus:ring-4 focus:ring-brand/15 transition aria-[invalid=true]:border-red-400";

function Field({ label, required, icon, error, children }: { label: string; required?: boolean; icon: React.ReactNode; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-bold text-ink">
        {label} {required && <span className="text-red-600">*</span>}
      </span>
      <span className="relative block">
        <span className="pointer-events-none absolute inset-y-0 start-0 flex w-12 items-center justify-center text-brand/70">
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
  const [deliveryChoice, setDelivery] = useState<"home" | "desk">("home");
  // the "best offer" starts selected when there is one
  const [qty, setQty] = useState((product.offers.find((o) => o.best) ?? product.offers[0])?.qty ?? 1);
  const [communesData, setCommunesData] = useState<{ code: number; items: Commune[] } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const wilaya = wilayas.find((w) => w.code === wilayaCode);
  const communes = communesData && communesData.code === wilayaCode ? communesData.items : [];
  const loadingCommunes = !!wilayaCode && askCommune && communesData?.code !== wilayaCode;
  // When DHD is connected each commune says whether it has a stop desk.
  const deskKnown = communes.some((c) => c.desk !== undefined);
  const deskCommunes = deskKnown ? communes.filter((c) => c.desk) : communes;
  const noDeskHere = !!wilaya && askCommune && !loadingCommunes && deskKnown && deskCommunes.length === 0;
  const deskOk = allowDesk && (!wilaya || wilaya.deskPrice != null) && !noDeskHere;
  const delivery: "home" | "desk" = deskOk ? deliveryChoice : "home";
  const shownCommunes = delivery === "desk" ? deskCommunes : communes;
  const commune = shownCommunes.find((c) => c.id === communeId);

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
  const freeDesk = !!product.offers.find((o) => o.qty === qty)?.freeDesk;
  const shipping = useMemo(() => {
    if (product.freeShipping) return 0;
    if (!wilaya) return null;
    if (delivery === "desk") return freeDesk ? 0 : (wilaya.deskPrice ?? wilaya.homePrice);
    return commune?.homePrice ?? wilaya.homePrice;
  }, [product.freeShipping, wilaya, commune, delivery, freeDesk]);
  const total = shipping == null ? null : subtotal + shipping;

  // Abandoned cart: save the partly filled form once the phone looks valid.
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startedRef = useRef(false);
  useEffect(() => {
    const p = normalizePhone(phone);
    if (!draftToken || !PHONE_RE.test(p)) return;
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(() => {
      if (!startedRef.current) {
        startedRef.current = true;
        track("InitiateCheckout", { content_ids: [String(product.id)], content_name: product.name, num_items: qty });
      }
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
          landingPageId: landingPageId ?? null,
        }),
      }).catch(() => {});
    }, 1200);
  }, [draftToken, phone, name, wilayaCode, communeId, qty, product.id, landingPageId]);

  function validate() {
    const e: Record<string, string> = {};
    if (name.trim().length < 2) e.name = "يرجى إدخال الاسم الكامل";
    if (!PHONE_RE.test(normalizePhone(phone))) e.phone = "رقم الهاتف غير صحيح (مثال: 0550123456)";
    if (!wilayaCode) e.wilaya = "يرجى اختيار الولاية";
    if (askCommune && wilayaCode && shownCommunes.length > 0 && !commune) e.commune = delivery === "desk" ? "يرجى اختيار بلدية المكتب" : "يرجى اختيار البلدية";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  // Fake-order signals: time spent on the form and a hidden field bots fill in.
  const shownAt = useRef(0);
  // Rise in once when the form scrolls into view (class added only after mount, so no-JS still shows it).
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.9) return; // already on screen: no entrance
    el.classList.add("form-rise");
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          el.classList.add("is-in");
          io.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const honeypot = useRef<HTMLInputElement>(null);
  useEffect(() => {
    shownAt.current = Date.now();
  }, []);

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
          deliveryType: delivery,
          landingPageId: landingPageId ?? null,
          source: params.get("utm_source") ?? params.get("src") ?? null,
          draftToken,
          website: honeypot.current?.value || undefined,
          elapsedMs: shownAt.current ? Date.now() - shownAt.current : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setServerError(data?.error?.details?.[0]?.message ?? data?.error?.message ?? "تعذر إرسال الطلب");
        return;
      }
      localStorage.removeItem("checkout_draft_token");
      if (!data.duplicate && data.orderId) {
        track("Purchase", { value: data.total, content_ids: [String(product.id)], content_name: product.name, num_items: qty, order_id: String(data.orderId) });
      }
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
    <div ref={wrapRef} className="form-glow rounded-[28px]">
    <form id={formId} onSubmit={submit} noValidate className="relative scroll-mt-24 overflow-hidden rounded-[28px] bg-white shadow-[0_24px_60px_-28px_rgba(36,71,245,0.45)]">
      <input ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />
      <div className="bg-brand px-5 pb-6 pt-5 text-white">
        <h2 className="text-xl font-extrabold">{title}</h2>
        <p className="mt-1 text-sm text-white/80">املأ معلوماتك وسنتصل بك لتأكيد الطلب. الدفع عند الاستلام.</p>
      </div>

      <div className="-mt-3 rounded-t-[22px] bg-white px-4 pt-5 sm:px-6">
        {product.offers.length > 1 && (
          <fieldset className="mb-5 grid gap-2">
            <legend className="mb-2 text-sm font-bold text-ink">اختر العرض</legend>
            {product.offers.map((o) => {
              const active = o.qty === qty;
              const full = product.price * o.qty;
              const saved = full - o.price;
              return (
                <button
                  type="button"
                  key={o.qty}
                  aria-pressed={active}
                  onClick={() => setQty(o.qty)}
                  className={`relative flex items-center justify-between rounded-2xl border-2 px-4 py-3 text-right transition-colors ${o.best ? "mt-2" : ""} ${active ? "border-brand bg-brand-soft" : o.best ? "border-amber-300 hover:border-brand/40" : "border-slate-200 hover:border-brand/40"}`}
                >
                  {o.best && (
                    <span className="best-sticker">
                      <svg viewBox="0 0 24 24" className="size-3" fill="currentColor" aria-hidden><path d="m12 2.5 2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8z" /></svg>
                      أفضل عرض
                    </span>
                  )}
                  <span className="flex items-center gap-3">
                    <span className={`grid size-5 place-items-center rounded-full border-2 ${active ? "border-brand" : "border-slate-300"}`}>
                      {active && <span className="size-2.5 rounded-full bg-brand" />}
                    </span>
                    <span>
                      <span className="block font-bold text-ink">{o.label ?? `${o.qty} قطع`}</span>
                      <span className="mt-1 flex flex-wrap gap-1.5">
                        {saved > 0 && <span className="inline-block rounded-full bg-amber-100 px-2 text-[11px] font-bold text-amber-800">وفّر {dzd(saved)}</span>}
                        {o.freeDesk && !product.freeShipping && allowDesk && <FreeDeskLabel />}
                      </span>
                    </span>
                  </span>
                  <span className="text-left">
                    <span className="block whitespace-nowrap text-lg font-extrabold text-ink">{dzd(o.price)}</span>
                    {saved > 0 && <span className="block whitespace-nowrap text-xs text-slate-400 line-through">{dzd(full)}</span>}
                  </span>
                </button>
              );
            })}
          </fieldset>
        )}

        <div className="stagger space-y-4">
          <Field label="الإسم" required icon={I.user} error={errors.name}>
            <input className={inputBase} placeholder="الاسم واللقب" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name} />
          </Field>
          <Field label="الهاتف" required icon={I.phone} error={errors.phone}>
            <input
              className={`${inputBase} text-right`}
              placeholder="05 / 06 / 07 ..."
              inputMode="tel"
              autoComplete="tel"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              aria-invalid={!!errors.phone}
            />
          </Field>
          {deskOk && (
            <div role="radiogroup" aria-label="طريقة التوصيل" className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1">
              {(
                [
                  ["home", "إلى المنزل", wilaya ? (commune?.homePrice ?? wilaya.homePrice) : null],
                  ["desk", "إلى مكتب الشحن", wilaya?.deskPrice ?? null],
                ] as const
              ).map(([k, label, price]) => (
                <button
                  type="button"
                  role="radio"
                  aria-checked={delivery === k}
                  key={k}
                  onClick={() => {
                    setDelivery(k);
                    // a commune without a stop desk can't stay selected for desk delivery
                    if (k === "desk" && deskKnown && commune && !commune.desk) setCommuneId("");
                  }}
                  className={`rounded-xl px-3 py-2 text-sm font-bold transition-colors ${delivery === k ? "bg-white text-brand shadow-sm" : "text-slate-500"}`}
                >
                  {label}
                  {k === "desk" && freeDesk && !product.freeShipping ? (
                    <span key={qty} className="pop-in mt-0.5 block text-xs font-extrabold text-emerald-600">مجاني</span>
                  ) : (
                    price != null && !product.freeShipping && <span className="block text-xs font-semibold opacity-70">{dzd(price)}</span>
                  )}
                </button>
              ))}
            </div>
          )}
          {deskOk && freeDesk && product.offers.length <= 1 && !product.freeShipping && (
            <div className="-mt-2 flex justify-center"><FreeDeskLabel /></div>
          )}
          {noDeskHere && allowDesk && (
            <p className="-mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">لا يوجد مكتب شحن في هذه الولاية، التوصيل إلى المنزل فقط.</p>
          )}
          <div className={askCommune ? "grid gap-4 sm:grid-cols-2" : ""}>
            <Field label="الولاية" required icon={I.sign} error={errors.wilaya}>
              <select
                className={`${inputBase} appearance-none`}
                value={wilayaCode}
                onChange={(e) => {
                  setWilayaCode(e.target.value ? Number(e.target.value) : "");
                  setCommuneId("");
                }}
              >
                <option value="">اختر الولاية</option>
                {wilayas.map((w) => (
                  <option key={w.code} value={w.code}>
                    {String(w.code).padStart(2, "0")} - {w.nameAr}
                  </option>
                ))}
              </select>
            </Field>
            {askCommune && (
              <Field label={delivery === "desk" ? "بلدية مكتب الشحن" : "البلدية"} required icon={I.home} error={errors.commune}>
                <select
                  className={`${inputBase} appearance-none disabled:bg-slate-50 disabled:text-slate-400`}
                  value={communeId}
                  disabled={!wilayaCode || loadingCommunes}
                  onChange={(e) => setCommuneId(e.target.value ? Number(e.target.value) : "")}
                >
                  <option value="">
                    {loadingCommunes ? "جار التحميل..." : !wilayaCode ? "اختر الولاية أولا" : delivery === "desk" && deskKnown ? `اختر المكتب (${deskCommunes.length} متوفر)` : "اختر البلدية"}
                  </option>
                  {shownCommunes.map((c) => (
                    <option key={c.id} value={c.id}>{c.nameAr}</option>
                  ))}
                </select>
              </Field>
            )}
          </div>

        </div>
      </div>

      {/* receipt */}
      <div className="relative mx-4 mt-5 sm:mx-6">
        <div className="rounded-2xl border border-dashed border-brand/30 bg-brand-soft/60 px-4 py-3 text-[15px]">
          <div className="flex justify-between py-1 text-slate-600">
            <span>سعر المنتج <span className="text-xs">× {qty}</span></span>
            <span className="font-bold text-ink">{dzd(subtotal)}</span>
          </div>
          <div className="flex justify-between py-1 text-slate-600">
            <span>سعر التوصيل</span>
            <span className="font-bold text-ink">{product.freeShipping ? "مجاني" : shipping == null ? "اختر الولاية" : dzd(shipping)}</span>
          </div>
          <div className="mt-2 flex items-baseline justify-between border-t border-dashed border-brand/30 pt-3">
            <span className="font-extrabold text-ink">المجموع</span>
            <span className="text-2xl font-extrabold text-brand">{dzd(total ?? subtotal)}</span>
          </div>
        </div>
      </div>

      <div className="px-4 pb-5 pt-4 sm:px-6">
        <div className="flex items-stretch gap-3">
          <div className="flex items-stretch overflow-hidden rounded-2xl border border-slate-200" aria-label="الكمية">
            <button type="button" aria-label="زيادة" className="w-11 text-xl font-bold text-ink hover:bg-slate-50" onClick={() => setQty((q) => Math.min(q + 1, 50))}>+</button>
            <div className="num grid w-10 place-items-center border-x border-slate-200 text-lg font-bold">{qty}</div>
            <button type="button" aria-label="إنقاص" className="w-11 text-xl font-bold text-ink hover:bg-slate-50" onClick={() => setQty((q) => Math.max(q - 1, 1))}>−</button>
          </div>
          <button
            type="submit"
            disabled={submitting || !product.inStock}
            className="cta-live flex flex-1 items-center justify-center gap-2 rounded-2xl bg-brand py-4 text-lg font-extrabold text-white transition hover:bg-brand-deep focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/30 active:scale-[.97] disabled:opacity-60"
          >
            {submitting ? <span className="size-5 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <BagIcon className="cta-icon size-5" />}
            {product.inStock ? (submitting ? "جار إرسال الطلب..." : "اطلب الآن") : "نفدت الكمية"}
          </button>
        </div>
        {serverError && <div role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{serverError}</div>}
      </div>
    </form>
    </div>
  );
}

/** Animated "free stop desk delivery" label shown on offers that include it. */
function FreeDeskLabel() {
  return (
    <span className="free-desk">
      <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 6h11v9H3zM14 9h4l3 3v3h-7z" />
        <circle cx="7" cy="17" r="1.8" />
        <circle cx="17" cy="17" r="1.8" />
      </svg>
      توصيل مجاني للمكتب
    </span>
  );
}
