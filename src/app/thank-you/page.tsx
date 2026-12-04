import Link from "next/link";
import { getSettings } from "@/server/services/settings";
import { brandStyle } from "@/lib/storefront";
import { ThankYouDetails } from "./details";

export const dynamic = "force-dynamic";
export const metadata = { title: "شكرا لطلبك", robots: { index: false } };

export default async function ThankYou() {
  const s = await getSettings();
  return (
    <div style={brandStyle(s.primaryColor)} className="flex-1 grid place-items-center px-4 py-16">
      <div className="max-w-md w-full text-center rounded-3xl bg-white border border-stone-200 p-8 shadow-sm">
        <div className="mx-auto size-20 rounded-full bg-green-100 grid place-items-center text-4xl">✓</div>
        <h1 className="mt-5 text-2xl font-extrabold">تم استلام طلبك بنجاح</h1>
        <p className="mt-3 text-stone-600 leading-relaxed">{s.thankYouMessage}</p>
        <ThankYouDetails />
        {s.phone && (
          <p className="mt-4 text-sm text-stone-500">
            لأي استفسار: <a className="num font-bold" href={`tel:${s.phone}`}>{s.phone}</a>
          </p>
        )}
        <Link href="/" className="mt-6 inline-block rounded-2xl bg-brand px-6 py-3 font-bold text-white">مواصلة التسوق</Link>
      </div>
    </div>
  );
}
