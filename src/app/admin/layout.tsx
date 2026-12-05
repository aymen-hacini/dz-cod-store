import type { Metadata, Viewport } from "next";

/** Makes the admin installable as a home screen app ("طلباتي") on iPhone and Android. */
export const metadata: Metadata = {
  manifest: "/admin.webmanifest",
  appleWebApp: { capable: true, title: "طلباتي", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png", icon: "/icons/admin-192.png" },
  robots: { index: false },
};

export const viewport: Viewport = { themeColor: "#0a1a3f", viewportFit: "cover" };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
