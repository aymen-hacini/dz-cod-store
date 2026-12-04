import type { StoreSettings } from "@/server/services/settings";

export function TrustBadges() {
  const items = [
    { t: "الدفع عند الاستلام", d: "لا تدفع حتى تستلم طلبك", icon: "💵" },
    { t: "توصيل إلى 58 ولاية", d: "للمنزل أو للمكتب", icon: "🚚" },
    { t: "جودة مضمونة", d: "تفقد طلبك قبل الدفع", icon: "✅" },
  ];
  return (
    <div className="grid grid-cols-3 gap-2 text-center">
      {items.map((i) => (
        <div key={i.t} className="rounded-2xl bg-white border border-stone-200 p-3">
          <div className="text-2xl" aria-hidden>{i.icon}</div>
          <div className="text-[13px] font-bold mt-1 leading-tight">{i.t}</div>
          <div className="text-[11px] text-stone-500 mt-0.5 leading-tight">{i.d}</div>
        </div>
      ))}
    </div>
  );
}

export function Footer({ settings }: { settings: StoreSettings }) {
  const links = [
    settings.facebook && { href: settings.facebook, label: "فيسبوك" },
    settings.instagram && { href: settings.instagram, label: "إنستغرام" },
    settings.tiktok && { href: settings.tiktok, label: "تيك توك" },
  ].filter(Boolean) as { href: string; label: string }[];
  return (
    <footer className="mt-16 bg-brand-ink text-stone-300">
      <div className="mx-auto max-w-6xl px-4 py-10 grid gap-6 sm:grid-cols-3">
        <div>
          <div className="text-white text-lg font-extrabold">{settings.storeName}</div>
          {settings.tagline && <p className="mt-2 text-sm">{settings.tagline}</p>}
        </div>
        <div className="text-sm space-y-1">
          <div className="text-white font-bold mb-2">تواصل معنا</div>
          {settings.phone && <a className="block num text-right" href={`tel:${settings.phone}`}>{settings.phone}</a>}
          {settings.whatsapp && (
            <a className="block" href={`https://wa.me/213${settings.whatsapp.replace(/^0/, "")}`}>واتساب</a>
          )}
        </div>
        <div className="text-sm flex gap-4 sm:justify-end items-start">
          {links.map((l) => (
            <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="hover:text-white">{l.label}</a>
          ))}
        </div>
      </div>
      <div className="border-t border-white/10 text-center text-xs py-4">© {new Date().getFullYear()} {settings.storeName}. الدفع عند الاستلام.</div>
    </footer>
  );
}
