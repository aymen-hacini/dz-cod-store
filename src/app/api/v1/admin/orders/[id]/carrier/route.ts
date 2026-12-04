import { after } from "next/server";
import { adminRoute, body, intParam } from "@/server/http";
import { carrierAction, carrierActionInput } from "@/server/services/orders";
import { onOrderChanged } from "@/server/services/notify";

/** Act on the parcel at the shipping company: {"action":"validate"|"return"|"delete"|"history"} (DHD / ECOTRACK). */
export const POST = adminRoute<{ id: string }>(async ({ req, params, admin }) => {
  const id = intParam(params.id);
  const { action } = await body(req, carrierActionInput);
  const res = await carrierAction(id, action, admin.id);
  if (action === "delete") after(() => onOrderChanged([id]));
  return res;
});
