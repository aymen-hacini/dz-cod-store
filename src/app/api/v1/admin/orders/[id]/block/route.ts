import { z } from "zod";
import { adminRoute, body, intParam } from "@/server/http";
import { blockOrder } from "@/server/services/fraud";

const input = z.object({ phone: z.boolean().optional(), ip: z.boolean().optional(), reason: z.string().max(200).optional() });

/** Blacklist the phone and/or IP of this order: {"phone":true,"ip":true} */
export const POST = adminRoute<{ id: string }>(async ({ req, params }) => {
  const i = await body(req, input);
  return blockOrder(intParam(params.id), i, i.reason);
});
