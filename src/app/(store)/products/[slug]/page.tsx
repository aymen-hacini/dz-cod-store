import { Img } from "@/components/Img";
import { SIZES } from "@/lib/images";
import { notFound } from "next/navigation";
import { Gallery } from "@/components/store/Gallery";
import { OrderForm } from "@/components/store/OrderForm";
import { TrackView } from "@/components/store/TrackView";
import { ProductPixels } from "@/components/store/StorePixels";
import { StickyOrderBar } from "@/components/store/StickyOrderBar";
import { TrustBadges } from "@/components/store/Footer";
import { getProductBySlug } from "@/server/services/catalog";
import { getSettings } from "@/server/services/settings";
import { formWilayas } from "@/lib/storefront";
import { dzd } from "@/lib/format";

type Props = { params: Promise<{ slug: string }> };

const load = (slug: string) => getProductBySlug(decodeURIComponent(slug)).catch(() => null);

export async function generateMetadata({ params }: Props) {
  const p = await load((await params).slug);
  if (!p) return { title: "منتج" };
  return { title: p.name, description: p.shortDescription ?? undefined, openGraph: { images: p.images.slice(0, 1) } };
}

export default async function ProductPage({ params }: Props) {
  const p = await load((await params).slug);
  if (!p) notFound();
  const [wilayas, settings] = await Promise.all([formWilayas(), getSettings()]);
  const off = p.comparePrice && p.comparePrice > p.price ? Math.round((1 - p.price / p.comparePrice) * 100) : 0;

  return (
    <div className="pb-24">
      <ProductPixels productId={p.id} productName={p.name} />
      <TrackView id={p.id} name={p.name} price={p.price} />
      <div className="mx-auto max-w-6xl px-4 pt-6 grid gap-8 lg:grid-cols-2">
        <Gallery images={p.images} alt={p.name} />
        <div>
          <h1 className="text-2xl font-extrabold leading-snug text-ink sm:text-[32px] sm:leading-tight">{p.name}</h1>
          <div className="mt-3 flex items-center gap-3">
            <span className="text-3xl font-extrabold text-brand">{dzd(p.price)}</span>
            {off > 0 && (
              <>
                <span className="text-lg text-slate-400 line-through">{dzd(p.comparePrice)}</span>
                <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-sm font-extrabold text-ink">-{off}%</span>
              </>
            )}
          </div>
          {p.shortDescription && <p className="mt-4 max-w-prose leading-relaxed text-slate-600">{p.shortDescription}</p>}
          <div className="mt-6"><TrustBadges /></div>
          {/* On large screens the form sits next to the gallery */}
          <div className="mt-6 hidden lg:block">
            <OrderForm formId="order-form-desktop" product={p} wilayas={wilayas} askCommune={settings.askCommune} allowDesk={settings.allowDesk} />
          </div>
        </div>
      </div>

      {p.description && (
        <section className="mx-auto max-w-3xl px-4 mt-10">
          <h2 className="mb-3 text-xl font-extrabold text-ink">وصف المنتج</h2>
          <div className="whitespace-pre-line leading-loose text-slate-700">{p.description}</div>
        </section>
      )}

      {p.contentImages.length > 0 && (
        <section className="mx-auto mt-8 max-w-xl overflow-hidden sm:rounded-[28px]">
          {p.contentImages.map((src, i) => (
            <Img key={src + i} src={src} sizes={SIZES.column} loading="lazy" className="w-full block" />
          ))}
        </section>
      )}

      <div className="mx-auto max-w-xl px-4 mt-8 lg:hidden">
        <OrderForm product={p} wilayas={wilayas} askCommune={settings.askCommune} allowDesk={settings.allowDesk} />
      </div>
      <div className="lg:hidden"><StickyOrderBar /></div>
    </div>
  );
}
