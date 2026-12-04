import { z } from "zod";
import { adminRoute, body, intParam } from "@/server/http";
import { adjustStock } from "@/server/services/catalog";

/** {"set": 40} sets the stock, {"delta": -2} adjusts it. */
export const POST = adminRoute<{ id: string }>(async ({ req, params }) => {
  const i = await body(req, z.object({ set: z.number().int().min(0).optional(), delta: z.number().int().optional() }).refine((v) => v.set != null || v.delta != null, "set أو delta مطلوب"));
  return adjustStock(intParam(params.id), i);
});
