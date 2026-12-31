import { notFound } from "next/navigation";
import Link from "next/link";
import { ProductCard } from "@/components/store/ProductCard";
import { cachedCategoryBySlug, cachedProducts } from "@/server/services/storefront-cache";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> };

async function load(slug: string) {
  return cachedCategoryBySlug(decodeURIComponent(slug)).catch(() => null);
}

export async function generateMetadata({ params }: Props) {
  const c = await load((await params).slug);
  return { title: c?.name ?? "تصنيف" };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const page = Number((await searchParams).page ?? 1);
  const cat = await load(slug);
  if (!cat) notFound();
  const res = await cachedProducts({ categorySlug: cat.slug, page, limit: 24 });
  const pages = Math.ceil(res.total / res.limit);
  return (
    <div className="mx-auto max-w-6xl px-4 pt-6">
      <h1 className="mb-1 text-2xl font-extrabold text-ink">{cat.name}</h1>
      <p className="text-sm text-slate-500 mb-6">{res.total} منتج</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
        {res.items.map((p) => <ProductCard key={p.id} p={p} />)}
      </div>
      {pages > 1 && (
        <div className="mt-8 flex justify-center gap-2">
          {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
            <Link key={n} href={`?page=${n}`} className={`size-10 grid place-items-center rounded-xl border ${n === page ? "border-brand bg-brand text-white" : "bg-white"}`}>{n}</Link>
          ))}
        </div>
      )}
    </div>
  );
}
