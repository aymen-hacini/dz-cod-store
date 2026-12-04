import { adminRoute, body, query } from "@/server/http";
import { createManualOrder, listOrders, manualOrderInput, orderListQuery } from "@/server/services/orders";

/** List orders. Filters: status, q (name/phone/#id/tracking), wilayaCode, productId, from, to, page, limit. */
export const GET = adminRoute(async ({ req }) => listOrders(orderListQuery.parse(Object.fromEntries(query(req)))));
/** Create an order by hand (phone or WhatsApp orders). */
export const POST = adminRoute(async ({ req, admin }) => createManualOrder(await body(req, manualOrderInput), admin.id), { status: 201 });
