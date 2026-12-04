import { z } from "zod";
import { adminRoute, body } from "@/server/http";
import { bulkUpdateWilayas, listWilayas } from "@/server/services/locations";

export const GET = adminRoute(async () => ({ items: await listWilayas(true) }));

const item = z.object({
  code: z.number().int(),
  homePrice: z.number().int().min(0).optional(),
  deskPrice: z.number().int().min(0).optional(),
  deskAvailable: z.boolean().optional(),
  active: z.boolean().optional(),
});
/** Update many wilayas in one call: {"items": [{"code": 16, "homePrice": 400}, ...]} */
export const PATCH = adminRoute(async ({ req }) => bulkUpdateWilayas((await body(req, z.object({ items: z.array(item).min(1) }))).items));
