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
          <h2 className="text-xl font-extrabold mb-4">التصنيفات</h2>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
            {categories.map((c) => (
              <Link key={c.id} href={`/c/${c.slug}`} className="group text-center">
                <div className="aspect-square rounded-2xl bg-white border border-stone-200 overflow-hidden grid place-items-center group-hover:border-brand">
                  {c.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.image} alt={c.name} className="size-full object-cover" />
                  ) : (
                    <span className="text-3xl font-extrabold text-stone-300">{c.name.slice(0, 1)}</span>
                  )}
                </div>
                <div className="mt-2 text-sm font-bold leading-tight">{c.name}</div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {featured.items.length > 0 && (
        <section>
          <h2 className="text-xl font-extrabold mb-4">منتجات مميزة</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {featured.items.map((p) => <ProductCard key={p.id} p={p} />)}
          </div>
        </section>
      )}

      <section>
        <h2 className="text-xl font-extrabold mb-4">وصل حديثا</h2>
        {latest.items.length ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {latest.items.map((p) => <ProductCard key={p.id} p={p} />)}
          </div>
        ) : (
          <p className="text-stone-500">لا توجد منتجات بعد.</p>
        )}
      </section>
    </div>
  );
}
