import Link from "next/link";
import { dzd } from "@/lib/format";

export type CardProduct = {
  id: number;
  name: string;
  slug: string;
  price: number;
  comparePrice: number | null;
  images: string[];
  inStock: boolean;
};

export function ProductCard({ p }: { p: CardProduct }) {
  const off = p.comparePrice && p.comparePrice > p.price ? Math.round((1 - p.price / p.comparePrice) * 100) : 0;
  return (
    <Link href={`/products/${p.slug}`} className="group rounded-2xl bg-white border border-stone-200 overflow-hidden flex flex-col hover:shadow-lg transition-shadow">
      <div className="relative aspect-square bg-stone-100 overflow-hidden">
        {p.images[0] && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.images[0]} alt={p.name} loading="lazy" className="size-full object-cover group-hover:scale-105 transition-transform duration-500" />
        )}
        {off > 0 && <span className="absolute top-2 right-2 rounded-full bg-red-600 text-white text-xs font-bold px-2 py-0.5">-{off}%</span>}
        {!p.inStock && <span className="absolute inset-x-0 bottom-0 bg-black/70 text-white text-center text-sm py-1">نفدت الكمية</span>}
      </div>
      <div className="p-3 flex flex-col gap-1 flex-1">
        <h3 className="text-sm font-bold leading-snug line-clamp-2">{p.name}</h3>
        <div className="mt-auto flex items-baseline gap-2">
          <span className="text-base font-extrabold">{dzd(p.price)}</span>
          {off > 0 && <span className="text-xs text-stone-400 line-through">{dzd(p.comparePrice)}</span>}
        </div>
      </div>
    </Link>
  );
}
