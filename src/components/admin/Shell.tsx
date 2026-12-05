"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ToastProvider, cx } from "./ui";
import { api } from "./api";
import { AlertsButton, useOrderAlerts } from "./AdminAlerts";

const NAV: { href: string; label: string; icon: string; soon?: boolean }[] = [
  { href: "/admin", label: "الرئيسية", icon: "◧" },
  { href: "/admin/orders", label: "الطلبات", icon: "▤" },
  { href: "/admin/abandoned", label: "السلال المتروكة", icon: "◌" },
  { href: "/admin/products", label: "المنتجات والمخزون", icon: "▦" },
  { href: "/admin/categories", label: "التصنيفات", icon: "▣" },
  { href: "/admin/landing-pages", label: "صفحات الهبوط", icon: "▭" },
  { href: "/admin/banners", label: "البانرات", icon: "▬" },
  { href: "/admin/shipping", label: "أسعار التوصيل", icon: "⇄" },
  { href: "/admin/carriers", label: "شركات الشحن", icon: "⛟" },
  { href: "/admin/pixels", label: "البكسل والتحليلات", icon: "◎" },
  { href: "/admin/protection", label: "الحماية من المزيف", icon: "⛨" },
  { href: "/admin/sheets", label: "Google Sheets", icon: "▥" },
  { href: "/admin/telegram", label: "إشعارات تيليغرام", icon: "✈" },
  { href: "/admin/settings", label: "الإعدادات و API", icon: "⚙" },
];

export function AdminShell({ children, adminName }: { children: React.ReactNode; adminName: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));

  const nav = (
    <nav className="flex flex-col gap-0.5 p-3">
      {NAV.map((n) =>
        n.soon ? (
          <span key={n.href} className="flex cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-500">
            <span className="w-4 text-center">{n.icon}</span>
            {n.label}
            <span className="ms-auto rounded bg-white/10 px-1.5 text-[10px]">المرحلة 2</span>
          </span>
        ) : (
          <Link
            key={n.href}
            href={n.href}
            onClick={() => setOpen(false)}
            className={cx("flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold", active(n.href) ? "bg-brand text-white" : "text-slate-300 hover:bg-white/5 hover:text-white")}
          >
            <span className="w-4 text-center">{n.icon}</span>
            {n.label}
          </Link>
        ),
      )}
    </nav>
  );

  return (
    <ToastProvider>
      <AlertsRunner />
      <div className="min-h-screen bg-background lg:flex">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-ink text-slate-300 lg:flex">
          <div className="flex h-16 items-center gap-2 border-b border-white/10 px-5 font-extrabold text-white"><span className="size-3 rounded-[4px] bg-brand" aria-hidden />لوحة التحكم<span className="ms-auto"><AlertsButton dark /></span></div>
          <div className="flex-1 overflow-y-auto">{nav}</div>
          <Footer name={adminName} />
        </aside>
        <div className="lg:hidden sticky top-0 z-40 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur [padding-top:env(safe-area-inset-top)] box-content">
          <button onClick={() => setOpen(true)} className="text-2xl" aria-label="القائمة">☰</button>
          <span className="font-extrabold">لوحة التحكم</span>
          <div className="flex items-center gap-1">
            <AlertsButton />
            <Link href="/" target="_blank" className="text-xs text-slate-500">المتجر ↗</Link>
          </div>
        </div>
        {open && (
          <div className="lg:hidden fixed inset-0 z-50 bg-black/40" onClick={() => setOpen(false)}>
            <div className="flex h-full w-72 flex-col bg-ink text-slate-300" onClick={(e) => e.stopPropagation()}>
              <div className="flex h-14 items-center border-b border-white/10 px-5 font-extrabold text-white">لوحة التحكم</div>
              <div className="flex-1 overflow-y-auto">{nav}</div>
              <Footer name={adminName} />
            </div>
          </div>
        )}
        <main className="flex-1 min-w-0 p-4 lg:p-6">{children}</main>
      </div>
    </ToastProvider>
  );
}

function Footer({ name }: { name: string }) {
  return (
    <div className="flex items-center justify-between border-t border-white/10 p-3 text-sm">
      <div className="flex items-center gap-2 min-w-0">
        <span className="size-8 rounded-full bg-brand text-white grid place-items-center font-bold">{name.slice(0, 1)}</span>
        <span className="truncate font-semibold text-white">{name}</span>
      </div>
      <div className="flex gap-1">
        <Link href="/" target="_blank" className="rounded px-2 py-1 text-xs hover:bg-white/10">المتجر</Link>
        <button
          className="rounded px-2 py-1 text-xs hover:bg-white/10"
          onClick={async () => {
            await api("/auth/logout", { method: "POST" });
            window.location.href = "/admin/login";
          }}
        >
          خروج
        </button>
      </div>
    </div>
  );
}

/** Watches for new orders while the admin is open and rings the cash register. */
function AlertsRunner() {
  useOrderAlerts();
  return null;
}
