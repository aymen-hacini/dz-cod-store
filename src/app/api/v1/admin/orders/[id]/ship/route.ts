import { adminRoute, body, intParam } from "@/server/http";
import { shipInput, shipOrder } from "@/server/services/orders";

/** Send a confirmed order to a shipping company. Returns 409 "not_confirmed" otherwise. */
export const POST = adminRoute<{ id: string }>(async ({ req, params, admin }) => shipOrder(intParam(params.id), await body(req, shipInput), admin.id));
