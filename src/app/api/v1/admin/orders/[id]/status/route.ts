import { adminRoute, body, intParam } from "@/server/http";
import { after } from "next/server";
import { changeStatus, statusInput } from "@/server/services/orders";
import { onOrderChanged } from "@/server/services/notify";
import { onMarkedSpam } from "@/server/services/fraud";

export const POST = adminRoute<{ id: string }>(async ({ req, params, admin }) => {
  const i = await body(req, statusInput);
  const id = intParam(params.id);
  const res = await changeStatus(id, i.status, admin.id, i.note);
  after(() => onOrderChanged([id]));
  if (i.status === "spam") after(() => onMarkedSpam([id]));
  return res;
});
