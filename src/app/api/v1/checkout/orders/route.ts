import { route, body } from "@/server/http";
import { checkoutInput, createOrderFromCheckout } from "@/server/services/orders";
import { rateLimit } from "@/server/rate-limit";
import { after } from "next/server";
import { onOrderCreated } from "@/server/services/notify";

/** Place a cash-on-delivery order. No account needed. */
export const POST = route(
  async ({ req }) => {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    rateLimit(`order:${ip}`, 10, 10 * 60_000);
    const input = await body(req, checkoutInput);
    const res = await createOrderFromCheckout(input, { ip, userAgent: req.headers.get("user-agent") });
    if (!res.duplicate) after(() => onOrderCreated(res.id, new URL(req.url).origin));
    return { orderId: res.id, total: res.total, duplicate: res.duplicate };
  },
  { status: 201 },
);
