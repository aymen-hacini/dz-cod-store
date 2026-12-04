import { z } from "zod";
import { adminRoute, body } from "@/server/http";
import { getIntegrations, maskIntegrations, stripMasked, updateIntegrations } from "@/server/services/integrations";

/** Shipping companies, pixels, Google Sheets and Telegram settings. Secrets come back masked. */
export const GET = adminRoute(async () => maskIntegrations(await getIntegrations()));

/** Partial update. Send only the sections you change; masked values are ignored. */
export const PATCH = adminRoute(async ({ req }) => {
  const patch = stripMasked(await body(req, z.record(z.string(), z.unknown())));
  delete (patch as Record<string, unknown>).lastTrackingSync;
  return maskIntegrations(await updateIntegrations(patch));
});
