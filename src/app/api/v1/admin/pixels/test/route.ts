import { z } from "zod";
import { adminRoute, body } from "@/server/http";
import { resolvePixels, sendServerEvent } from "@/server/services/capi";
import { clientIp } from "@/server/request";

const input = z.object({ productId: z.number().int().positive().optional(), landingPageId: z.number().int().positive().optional() });

function verdict(name: string, r: unknown, testCode: string | undefined) {
  if (!r) return `${name}: لا يوجد بكسل`;
  if (typeof r === "object" && "skipped" in r) return `${name}: البكسل يعمل في المتصفح فقط (أضف Access Token لتفعيل الإرسال من الخادم)`;
  const x = r as { ok: boolean; status: number; data: unknown };
  const d = x.data as { code?: number; message?: string; error?: { message?: string }; events_received?: number };
  if (name === "TikTok" ? x.ok && d?.code === 0 : x.ok) return `${name}: ✓ وصل الحدث${testCode ? ` (رمز الاختبار ${testCode})` : ""}`;
  return `${name}: ✗ ${d?.error?.message ?? d?.message ?? (typeof x.data === "string" ? x.data : x.status)}`;
}

/**
 * Send a server-side test PageView to the pixels that apply to a product / landing page
 * (or the store-wide pixels). Use the Test Events tab in Meta / TikTok to see it.
 */
export const POST = adminRoute(async ({ req }) => {
  const i = await body(req, input);
  const pixels = await resolvePixels(i);
  const r = await sendServerEvent(pixels, {
    event: "PageView",
    eventId: `test-${Date.now()}`,
    url: req.headers.get("referer"),
    ip: clientIp(req),
    userAgent: req.headers.get("user-agent"),
  });
  return {
    meta: pixels.meta?.id ?? null,
    tiktok: pixels.tiktok?.id ?? null,
    messages: [verdict("Meta", r.meta, pixels.meta?.testCode), verdict("TikTok", r.tiktok, pixels.tiktok?.testCode)],
  };
});
