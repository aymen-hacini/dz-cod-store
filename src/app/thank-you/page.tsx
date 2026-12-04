import Link from "next/link";
import { getSettings } from "@/server/services/settings";
import { brandStyle } from "@/lib/storefront";
import { ThankYouDetails } from "./details";
import { ProductPixels, StorePixels } from "@/components/store/StorePixels";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "شكرا لطلبك", robots: { index: false } };

async function orderProduct(id: number) {
  if (!Number.isInteger(id) || id <= 0) return null;
  const [r] = await db
    .select({ productId: t.orderItems.productId, name: t.orderItems.productName, landingPageId: t.orders.landingPageId })
    .from(t.orders)
    .innerJoin(t.orderItems, eq(t.orderItems.orderId, t.orders.id))
    .where(eq(t.orders.id, id))
    .limit(1)
    .catch(() => []);
  return r?.productId ? r : null;
}

export default async function ThankYou({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const [s, op] = await Promise.all([getSettings(), searchParams.then((q) => orderProduct(Number(q.order)))]);
  return (
    <div style={brandStyle(s.primaryColor)} className="flex-1 grid place-items-center px-4 py-16">
      <div className="w-full max-w-md rounded-[28px] border border-brand/15 bg-white p-8 text-center shadow-[0_24px_60px_-28px_rgba(36,71,245,0.45)]">
        <div className="mx-auto grid size-20 place-items-center rounded-full bg-brand-soft text-brand"><svg viewBox="0 0 24 24" className="size-10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12.5 4.5 4.5L19 7.5" /></svg></div>
        <h1 className="mt-5 text-2xl font-extrabold text-ink">وصلنا طلبك</h1>
        <p className="mt-3 text-slate-600 leading-relaxed">{s.thankYouMessage}</p>
        <ThankYouDetails />
        {s.phone && (
          <p className="mt-4 text-sm text-slate-500">
            لأي استفسار: <a className="num font-bold" href={`tel:${s.phone}`}>{s.phone}</a>
          </p>
        )}
        {op ? <ProductPixels productId={op.productId!} landingPageId={op.landingPageId} productName={op.name} /> : <StorePixels />}
        <Link href="/" className="mt-6 inline-block rounded-2xl bg-brand px-6 py-3 font-bold text-white hover:bg-brand-deep">مواصلة التسوق</Link>
      </div>
    </div>
  );
}
