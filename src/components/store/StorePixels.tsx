import { getPublicPixels } from "@/server/services/integrations";
import { PixelScripts } from "./Pixels";

/** Server wrapper: reads pixel IDs from the database and renders the tags (nothing when none are set). */
export async function StorePixels() {
  const p = await getPublicPixels();
  if (!p.metaPixelId && !p.tiktokPixelId && !p.gaId) return null;
  return <PixelScripts {...p} />;
}
