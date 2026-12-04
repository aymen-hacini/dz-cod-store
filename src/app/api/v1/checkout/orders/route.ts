import { route, body } from "@/server/http";
import { checkoutInput, createOrderFromCheckout } from "@/server/services/orders";
import { rateLimit } from "@/server/rate-limit";
import { after } from "next/server";
import { onOrderCreated } from "@/server/services/notify";
import { purchaseEvent } from "@/server/services/capi";
import { clientIp, trackingCookies } from "@/server/request";

/** Place a cash-on-delivery order. No account needed. */
export const POST = route(
  async ({ req }) => {
    const ip = clientIp(req);
    rateLimit(`order:${ip}`, 10, 10 * 60_000);
    const input = await body(req, checkoutInput);
    const res = await createOrderFromCheckout(input, { ip, userAgent: req.headers.get("user-agent") });
    if (!res.duplicate) {
      const ck = trackingCookies(req);
      const url = req.headers.get("referer");
      after(() => onOrderCreated(res.id, new URL(req.url).origin));
      // Server-side Purchase to the product's Meta / TikTok pixel (skipped for likely fake orders).
      if (res.risk < 60) after(() => purchaseEvent(res.id, { ...ck, url }));
    }
    return { orderId: res.id, total: res.total, duplicate: res.duplicate };
  },
  { status: 201 },
);
