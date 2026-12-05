import { desc } from "drizzle-orm";
import { db, t } from "@/db";
import { adminRoute } from "@/server/http";

/** Id of the newest order: the open admin app polls this to ring the cash register. */
export const GET = adminRoute(async () => {
  const [o] = await db.select({ id: t.orders.id, total: t.orders.total, customerName: t.orders.customerName }).from(t.orders).orderBy(desc(t.orders.id)).limit(1);
  return { id: o?.id ?? 0, total: o?.total ?? 0, customerName: o?.customerName ?? null };
});
