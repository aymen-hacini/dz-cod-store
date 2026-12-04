import Link from "next/link";
import type { StoreSettings } from "@/server/services/settings";

type Cat = { id: number; name: string; slug: string };

export function Header({ settings, categories }: { settings: StoreSettings; categories: Cat[] }) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-stone-200">
      {settings.announcement && (
        <div className="bg-brand-ink text-white text-center text-sm py-1.5 px-3">{settings.announcement}</div>
      )}
      <div className="mx-auto max-w-6xl px-4 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2 min-w-0">
          {settings.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={settings.logo} alt={settings.storeName} className="h-10 w-auto" />
          ) : (
            <span className="text-xl font-extrabold truncate">{settings.storeName}</span>
          )}
        </Link>
        {settings.phone && (
          <a href={`tel:${settings.phone}`} className="flex items-center gap-2 rounded-full bg-stone-100 px-3 py-1.5 text-sm font-bold">
            <PhoneIcon />
            <span className="num">{settings.phone}</span>
          </a>
        )}
      </div>
      {categories.length > 0 && (
        <nav className="mx-auto max-w-6xl px-4 pb-2 flex gap-2 overflow-x-auto no-scrollbar">
          {categories.map((c) => (
            <Link
              key={c.id}
              href={`/c/${c.slug}`}
              className="whitespace-nowrap rounded-full border border-stone-200 px-4 py-1 text-sm hover:border-brand hover:text-brand-ink hover:bg-brand/10"
            >
              {c.name}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}

export function PhoneIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1l-2.3 2.2Z" />
    </svg>
  );
}
