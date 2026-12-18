import Link from "next/link";
import { dzd } from "@/lib/format";
import { Img } from "@/components/Img";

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
    <Link href={`/products/${p.slug}`} className="group flex flex-col rounded-[24px] bg-white p-2 ring-1 ring-slate-200/70 transition hover:ring-brand/40">
      <div className="relative aspect-square overflow-hidden rounded-[18px] bg-slate-100">
        {p.images[0] && (
          <Img src={p.images[0]} alt={p.name} sizes="(min-width: 1024px) 280px, (min-width: 640px) 33vw, 50vw" loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
        )}
        {off > 0 && <span className="absolute right-2 top-2 rounded-full bg-amber-400 px-2 py-0.5 text-xs font-extrabold text-ink">-{off}%</span>}
        {!p.inStock && <span className="absolute inset-x-2 bottom-2 rounded-full bg-white/90 py-1 text-center text-xs font-bold text-slate-700">نفدت الكمية</span>}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 px-2 pb-2 pt-3">
        <h3 className="line-clamp-2 text-sm font-bold leading-snug text-ink">{p.name}</h3>
        <div className="mt-auto flex items-baseline gap-2">
          <span className="text-base font-extrabold text-brand">{dzd(p.price)}</span>
          {off > 0 && <span className="text-xs text-slate-400 line-through">{dzd(p.comparePrice)}</span>}
        </div>
      </div>
    </Link>
  );
}
