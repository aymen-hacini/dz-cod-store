import { Img } from "@/components/Img";
import Link from "next/link";
import { BannerSlider } from "@/components/store/BannerSlider";
import { ProductCard } from "@/components/store/ProductCard";
import { TrustBadges } from "@/components/store/Footer";
import { listPublicBanners, listPublicCategories, listPublicProducts } from "@/server/services/catalog";

export default async function Home() {
  const [banners, categories, featured, latest] = await Promise.all([
    listPublicBanners(),
    listPublicCategories(),
    listPublicProducts({ featured: true, limit: 8 }),
    listPublicProducts({ limit: 12 }),
  ]);
  return (
    <div className="mx-auto max-w-6xl px-4 pt-4 space-y-10">
      <BannerSlider banners={banners} />
      <TrustBadges />

      {categories.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-extrabold text-ink">تسوق حسب التصنيف</h2>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
            {categories.map((c) => (
              <Link key={c.id} href={`/c/${c.slug}`} className="group text-center">
                <div className="grid aspect-square place-items-center overflow-hidden rounded-full bg-brand-soft ring-2 ring-transparent transition group-hover:ring-brand">
                  {c.image ? (
                    <Img src={c.image} alt={c.name} sizes="(min-width: 640px) 160px, 33vw" loading="lazy" className="size-full object-cover" />
                  ) : (
                    <span className="text-3xl font-extrabold text-brand/40">{c.name.slice(0, 1)}</span>
                  )}
                </div>
                <div className="mt-2 text-sm font-bold leading-tight text-ink">{c.name}</div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {featured.items.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-extrabold text-ink">الأكثر طلبا</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {featured.items.map((p) => <ProductCard key={p.id} p={p} />)}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-4 text-xl font-extrabold text-ink">وصل حديثا</h2>
        {latest.items.length ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {latest.items.map((p) => <ProductCard key={p.id} p={p} />)}
          </div>
        ) : (
          <p className="text-slate-500">لم تتم إضافة منتجات بعد. أضفها من لوحة التحكم.</p>
        )}
      </section>
    </div>
  );
}
