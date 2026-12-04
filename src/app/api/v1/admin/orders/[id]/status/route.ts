import { adminRoute, body, intParam } from "@/server/http";
import { after } from "next/server";
import { changeStatus, statusInput } from "@/server/services/orders";
import { onOrderChanged } from "@/server/services/notify";

export const POST = adminRoute<{ id: string }>(async ({ req, params, admin }) => {
  const i = await body(req, statusInput);
  const id = intParam(params.id);
  const res = await changeStatus(id, i.status, admin.id, i.note);
  after(() => onOrderChanged([id]));
  return res;
});
