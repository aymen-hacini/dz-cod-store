import { adminRoute, body, intParam } from "@/server/http";
import { changeStatus, statusInput } from "@/server/services/orders";

export const POST = adminRoute<{ id: string }>(async ({ req, params, admin }) => {
  const i = await body(req, statusInput);
  return changeStatus(intParam(params.id), i.status, admin.id, i.note);
});
