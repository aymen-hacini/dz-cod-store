import { adminRoute, body, intParam } from "@/server/http";
import { after } from "next/server";
import { shipInput, shipOrder } from "@/server/services/orders";
import { onOrderChanged } from "@/server/services/notify";

/** Send a confirmed order to a shipping company. Returns 409 "not_confirmed" otherwise. */
export const POST = adminRoute<{ id: string }>(async ({ req, params, admin }) => {
  const id = intParam(params.id);
  const res = await shipOrder(id, await body(req, shipInput), admin.id);
  after(() => onOrderChanged([id]));
  return res;
});
