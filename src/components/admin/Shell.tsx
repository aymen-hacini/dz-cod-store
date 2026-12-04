"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ToastProvider, cx } from "./ui";
import { api } from "./api";

const NAV: { href: string; label: string; icon: string; soon?: boolean }[] = [
  { href: "/admin", label: "الرئيسية", icon: "◧" },
  { href: "/admin/orders", label: "الطلبات", icon: "▤" },
  { href: "/admin/abandoned", label: "السلال المتروكة", icon: "◌" },
  { href: "/admin/products", label: "المنتجات والمخزون", icon: "▦" },
  { href: "/admin/categories", label: "التصنيفات", icon: "▣" },
  { href: "/admin/landing-pages", label: "صفحات الهبوط", icon: "▭" },
  { href: "/admin/banners", label: "البانرات", icon: "▬" },
  { href: "/admin/shipping", label: "أسعار التوصيل", icon: "⇄" },
  { href: "/admin/carriers", label: "شركات الشحن", icon: "⛟", soon: true },
  { href: "/admin/pixels", label: "بكسل ميتا وتيك توك", icon: "◎", soon: true },
  { href: "/admin/sheets", label: "Google Sheets", icon: "▥", soon: true },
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
          <span key={n.href} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-stone-400 cursor-not-allowed">
            <span className="w-4 text-center">{n.icon}</span>
            {n.label}
            <span className="ms-auto rounded bg-stone-100 px-1.5 text-[10px]">المرحلة 2</span>
          </span>
        ) : (
          <Link
            key={n.href}
            href={n.href}
            onClick={() => setOpen(false)}
            className={cx("flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold", active(n.href) ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100")}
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
      <div className="min-h-screen bg-stone-50 lg:flex">
        <aside className="hidden lg:flex w-64 shrink-0 flex-col border-l border-stone-200 bg-white sticky top-0 h-screen">
          <div className="h-16 flex items-center px-5 border-b border-stone-200 font-extrabold">لوحة التحكم</div>
          <div className="flex-1 overflow-y-auto">{nav}</div>
          <Footer name={adminName} />
        </aside>
        <div className="lg:hidden sticky top-0 z-40 flex h-14 items-center justify-between border-b border-stone-200 bg-white px-4">
          <button onClick={() => setOpen(true)} className="text-2xl" aria-label="القائمة">☰</button>
          <span className="font-extrabold">لوحة التحكم</span>
          <Link href="/" target="_blank" className="text-xs text-stone-500">المتجر ↗</Link>
        </div>
        {open && (
          <div className="lg:hidden fixed inset-0 z-50 bg-black/40" onClick={() => setOpen(false)}>
            <div className="h-full w-72 bg-white flex flex-col" onClick={(e) => e.stopPropagation()}>
              <div className="h-14 flex items-center px-5 border-b font-extrabold">لوحة التحكم</div>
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
    <div className="border-t border-stone-200 p-3 flex items-center justify-between text-sm">
      <div className="flex items-center gap-2 min-w-0">
        <span className="size-8 rounded-full bg-stone-900 text-white grid place-items-center font-bold">{name.slice(0, 1)}</span>
        <span className="truncate font-semibold">{name}</span>
      </div>
      <div className="flex gap-1">
        <Link href="/" target="_blank" className="rounded px-2 py-1 text-xs hover:bg-stone-100">المتجر</Link>
        <button
          className="rounded px-2 py-1 text-xs hover:bg-stone-100"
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
