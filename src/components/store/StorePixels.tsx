import { getPublicPixels } from "@/server/services/integrations";
import { resolvePixels } from "@/server/services/capi";
import { Pixels } from "./Pixels";

/** Store-wide pixels (home, categories, pages without their own pixel). */
export async function StorePixels() {
  const p = await getPublicPixels();
  if (!p.metaPixelId && !p.tiktokPixelId && !p.gaId) return null;
  const r = await resolvePixels({}).catch(() => null);
  return <Pixels prio={0} set={{ meta: p.metaPixelId, tiktok: p.tiktokPixelId, ga: p.gaId, server: !!(r?.meta?.token || r?.tiktok?.token) }} />;
}

/**
 * The pixels of one product / landing page (falls back to the store-wide ones field by field).
 * Rendered on product pages, landing pages and the thank-you page.
 */
export async function ProductPixels({ productId, landingPageId, productName }: { productId: number; landingPageId?: number | null; productName?: string }) {
  const [r, g] = await Promise.all([resolvePixels({ productId, landingPageId }).catch(() => null), getPublicPixels()]);
  const set = {
    meta: r?.meta?.id ?? "",
    tiktok: r?.tiktok?.id ?? "",
    ga: g.gaId,
    server: !!(r?.meta?.token || r?.tiktok?.token),
    productId,
    landingPageId: landingPageId ?? null,
    productName,
  };
  if (!set.meta && !set.tiktok && !set.ga) return null;
  return <Pixels prio={1} set={set} />;
}
