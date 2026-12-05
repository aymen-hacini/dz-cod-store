import { notFound } from "next/navigation";
import { OrderForm } from "@/components/store/OrderForm";
import { StickyOrderBar } from "@/components/store/StickyOrderBar";
import { TrustBadges } from "@/components/store/Footer";
import { getLandingBySlug } from "@/server/services/catalog";
import { getSettings } from "@/server/services/settings";
import { brandStyle, formWilayas } from "@/lib/storefront";
import { ProductPixels } from "@/components/store/StorePixels";
import { TrackView } from "@/components/store/TrackView";
import { LandingFaq, LandingStory } from "@/components/store/LandingSections";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };
const load = (slug: string) => getLandingBySlug(decodeURIComponent(slug)).catch(() => null);

export async function generateMetadata({ params }: Props) {
  const lp = await load((await params).slug);
  return { title: lp?.title ?? "عرض خاص", openGraph: { images: lp?.images.slice(0, 1) ?? [] } };
}

/** Distraction-free landing page: stacked images, then the order form, with a sticky order bar. */
export default async function LandingPage({ params }: Props) {
  const lp = await load((await params).slug);
  if (!lp) notFound();
  const [wilayas, settings] = await Promise.all([formWilayas(), getSettings()]);
  const c = lp.content ?? {};
  return (
    <div style={brandStyle(settings.primaryColor)} className="bg-white pb-28">
      <div className="mx-auto max-w-xl">
        <LandingStory c={c} images={lp.images} headline={lp.headline} title={lp.title} cta={c.cta || "اطلب الآن"} />
        <div className="px-3 pt-6 space-y-5">
          <TrustBadges />
          <TrackView id={lp.product.id} name={lp.product.name} price={lp.product.price} />
          <ProductPixels productId={lp.product.id} landingPageId={lp.id} productName={lp.product.name} />
          <OrderForm product={lp.product} wilayas={wilayas} landingPageId={lp.id} askCommune={settings.askCommune} allowDesk={settings.allowDesk} />
          {settings.phone && (
            <a href={`tel:${settings.phone}`} className="block text-center text-sm text-slate-600">
              للاستفسار اتصل بنا: <span className="num font-bold">{settings.phone}</span>
            </a>
          )}
        </div>
        <LandingFaq c={c} />
      </div>
      <StickyOrderBar label={c.cta || "اطلب الآن"} />
    </div>
  );
}
