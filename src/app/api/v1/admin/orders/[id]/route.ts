import { adminRoute, body, intParam } from "@/server/http";
import { deleteOrder, getOrder, orderPatch, updateOrder } from "@/server/services/orders";

type P = { id: string };
export const GET = adminRoute<P>(async ({ params }) => getOrder(intParam(params.id)));
export const PATCH = adminRoute<P>(async ({ req, params, admin }) => updateOrder(intParam(params.id), await body(req, orderPatch), admin.id));
export const DELETE = adminRoute<P>(async ({ params }) => deleteOrder(intParam(params.id)));
