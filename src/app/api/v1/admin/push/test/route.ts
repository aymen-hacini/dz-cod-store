import { adminRoute } from "@/server/http";
import { pushAll } from "@/server/services/push";
import { rateLimit } from "@/server/rate-limit";

/** Send a test banner to this admin's devices. */
export const POST = adminRoute(async ({ admin }) => {
  rateLimit(`push-test:${admin.id}`, 10, 10 * 60_000);
  return pushAll({ title: "🛒 طلب جديد #تجربة: 4 300 د.ج", body: "هكذا تصلك الإشعارات عند كل طلب جديد", url: "/admin/orders", tag: "test" }, admin.id);
});
