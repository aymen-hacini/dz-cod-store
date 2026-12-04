import { adminRoute, body, query } from "@/server/http";
import { after } from "next/server";
import { createManualOrder, listOrders, manualOrderInput, orderListQuery, syncShipments } from "@/server/services/orders";
import { onOrderCreated } from "@/server/services/notify";

/** List orders. Filters: status, q (name/phone/#id/tracking), wilayaCode, productId, from, to, page, limit. */
export const GET = adminRoute(async ({ req }) => {
  // Refresh shipment statuses in the background at most every 15 minutes while the panel is used.
  after(() => syncShipments({ onlyIfOlderThanMin: 15 }).catch((e) => console.error("[tracking]", e)));
  return listOrders(orderListQuery.parse(Object.fromEntries(query(req))));
});
/** Create an order by hand (phone or WhatsApp orders). */
export const POST = adminRoute(
  async ({ req, admin }) => {
    const res = await createManualOrder(await body(req, manualOrderInput), admin.id);
    if (!res.duplicate) after(() => onOrderCreated(res.id, new URL(req.url).origin));
    return res;
  },
  { status: 201 },
);
