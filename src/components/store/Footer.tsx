import type { StoreSettings } from "@/server/services/settings";
import { CashIcon, ShieldIcon, TruckIcon } from "./Icons";

const PROMISES = [
  { t: "الدفع عند الاستلام", d: "لا تدفع حتى يصلك طلبك", Icon: CashIcon },
  { t: "توصيل لـ 58 ولاية", d: "إلى المنزل أو مكتب الشحن", Icon: TruckIcon },
  { t: "عاين قبل الدفع", d: "افتح الطرد وتأكد منه", Icon: ShieldIcon },
];

/** Three store promises in one quiet strip. */
export function TrustBadges() {
  return (
    <ul className="grid grid-cols-3 divide-x divide-x-reverse divide-slate-200 rounded-2xl border border-slate-200 bg-white py-3">
      {PROMISES.map(({ t, d, Icon }) => (
        <li key={t} className="flex flex-col items-center gap-1.5 px-2 text-center sm:flex-row sm:gap-3 sm:px-4 sm:text-right">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
            <Icon />
          </span>
          <span>
            <span className="block text-[13px] font-bold leading-tight text-ink">{t}</span>
            <span className="mt-0.5 hidden text-xs leading-tight text-slate-500 sm:block">{d}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function Footer({ settings }: { settings: StoreSettings }) {
  const links = [
    settings.facebook && { href: settings.facebook, label: "فيسبوك" },
    settings.instagram && { href: settings.instagram, label: "إنستغرام" },
    settings.tiktok && { href: settings.tiktok, label: "تيك توك" },
  ].filter(Boolean) as { href: string; label: string }[];
  return (
    <footer className="mt-20 bg-ink text-slate-300">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-3">
        <div>
          <div className="flex items-center gap-2 text-lg font-extrabold text-white">
            <span className="size-3 rounded-[4px] bg-brand" aria-hidden />
            {settings.storeName}
          </div>
          {settings.tagline && <p className="mt-3 max-w-xs text-sm leading-relaxed">{settings.tagline}</p>}
        </div>
        <div className="space-y-1.5 text-sm">
          <div className="mb-3 font-bold text-white">تواصل معنا</div>
          {settings.phone && <a className="num block text-right hover:text-white" href={`tel:${settings.phone}`}>{settings.phone}</a>}
          {settings.whatsapp && (
            <a className="block hover:text-white" href={`https://wa.me/213${settings.whatsapp.replace(/^0/, "")}`}>واتساب</a>
          )}
        </div>
        <div className="flex items-start gap-5 text-sm sm:justify-end">
          {links.map((l) => (
            <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="hover:text-white">{l.label}</a>
          ))}
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-slate-400">© {new Date().getFullYear()} {settings.storeName}</div>
    </footer>
  );
}
