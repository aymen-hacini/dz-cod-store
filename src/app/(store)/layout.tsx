import { Header } from "@/components/store/Header";
import { Footer } from "@/components/store/Footer";
import { getSettings } from "@/server/services/settings";
import { listPublicCategories } from "@/server/services/catalog";
import { brandStyle } from "@/lib/storefront";
import { StorePixels } from "@/components/store/StorePixels";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const s = await getSettings();
  return { title: { default: s.storeName, template: `%s | ${s.storeName}` }, description: s.tagline ?? undefined };
}

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [settings, categories] = await Promise.all([getSettings(), listPublicCategories()]);
  return (
    <div style={brandStyle(settings.primaryColor)} className="flex min-h-full flex-1 flex-col">
      <Header settings={settings} categories={categories} />
      <main className="flex-1">{children}</main>
      <Footer settings={settings} />
      <StorePixels />
    </div>
  );
}
