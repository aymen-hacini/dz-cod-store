import { after } from "next/server";
import { z } from "zod";
import { route, body } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { resolvePixels, sendServerEvent } from "@/server/services/capi";
import { clientIp, trackingCookies } from "@/server/request";

const input = z.object({
  event: z.enum(["PageView", "ViewContent", "InitiateCheckout"]),
  eventId: z.string().min(4).max(100),
  productId: z.number().int().positive().optional(),
  landingPageId: z.number().int().positive().nullable().optional(),
  productName: z.string().max(200).optional(),
  value: z.number().min(0).optional(),
  quantity: z.number().int().min(1).max(100).optional(),
  url: z.string().max(1000).optional(),
});

/**
 * Server-side copy of a browser pixel event (Meta Conversions API + TikTok Events API),
 * sent to the pixel of the product / landing page. Same eventId as the browser event for deduplication.
 * Purchase is not accepted here: it is sent by the server when the order is created.
 */
export const POST = route(async ({ req }) => {
  const ip = clientIp(req);
  rateLimit(`events:${ip}`, 60, 60_000);
  const e = await body(req, input);
  const ck = trackingCookies(req);
  const userAgent = req.headers.get("user-agent");
  after(async () => {
    const pixels = await resolvePixels({ productId: e.productId, landingPageId: e.landingPageId });
    if (!pixels.meta?.token && !pixels.tiktok?.token) return;
    await sendServerEvent(pixels, { ...e, ...ck, ip, userAgent, url: e.url ?? req.headers.get("referer") });
  });
  return { ok: true };
});
