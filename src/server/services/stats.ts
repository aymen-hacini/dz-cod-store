import { and, gte, lte, sql, eq } from "drizzle-orm";
import { db, t } from "@/db";

/** Dashboard numbers for a date range (defaults to the last 30 days). */
export async function getStats(from?: Date, to?: Date) {
  const end = to ?? new Date();
  const start = from ?? new Date(end.getTime() - 30 * 86400_000);
  const range = and(gte(t.orders.createdAt, start), lte(t.orders.createdAt, end));

  const [totals] = await db
    .select({
      orders: sql<number>`count(*)::int`,
      confirmed: sql<number>`count(*) filter (where ${t.orders.confirmedAt} is not null)::int`,
      delivered: sql<number>`count(*) filter (where ${t.orders.status} = 'delivered')::int`,
      returned: sql<number>`count(*) filter (where ${t.orders.status} = 'returned')::int`,
      cancelled: sql<number>`count(*) filter (where ${t.orders.status} in ('cancelled','spam'))::int`,
      pending: sql<number>`count(*) filter (where ${t.orders.status} in ('pending','callback'))::int`,
      revenue: sql<number>`coalesce(sum(${t.orders.subtotal} - ${t.orders.discount}) filter (where ${t.orders.status} = 'delivered'),0)::int`,
      pipeline: sql<number>`coalesce(sum(${t.orders.subtotal} - ${t.orders.discount}) filter (where ${t.orders.status} in ('confirmed','shipped','in_transit')),0)::int`,
    })
    .from(t.orders)
    .where(range);

  const daily = await db
    .select({
      day: sql<string>`to_char(date_trunc('day', ${t.orders.createdAt} at time zone 'Africa/Algiers'), 'YYYY-MM-DD')`,
      orders: sql<number>`count(*)::int`,
      confirmed: sql<number>`count(*) filter (where ${t.orders.confirmedAt} is not null)::int`,
      delivered: sql<number>`count(*) filter (where ${t.orders.status} = 'delivered')::int`,
    })
    .from(t.orders)
    .where(range)
    .groupBy(sql`1`)
    .orderBy(sql`1`);

  const topProducts = await db
    .select({
      productId: t.orderItems.productId,
      name: t.orderItems.productName,
      orders: sql<number>`count(distinct ${t.orders.id})::int`,
      quantity: sql<number>`sum(${t.orderItems.quantity})::int`,
      confirmed: sql<number>`count(distinct ${t.orders.id}) filter (where ${t.orders.confirmedAt} is not null)::int`,
    })
    .from(t.orderItems)
    .innerJoin(t.orders, eq(t.orders.id, t.orderItems.orderId))
    .where(range)
    .groupBy(t.orderItems.productId, t.orderItems.productName)
    .orderBy(sql`3 desc`)
    .limit(10);

  const topWilayas = await db
    .select({
      code: t.orders.wilayaCode,
      name: t.wilayas.nameAr,
      orders: sql<number>`count(*)::int`,
      delivered: sql<number>`count(*) filter (where ${t.orders.status} = 'delivered')::int`,
    })
    .from(t.orders)
    .leftJoin(t.wilayas, eq(t.wilayas.code, t.orders.wilayaCode))
    .where(range)
    .groupBy(t.orders.wilayaCode, t.wilayas.nameAr)
    .orderBy(sql`3 desc`)
    .limit(10);

  const byCarrier = await db
    .select({
      carrier: t.orders.carrier,
      shipped: sql<number>`count(*)::int`,
      inTransit: sql<number>`count(*) filter (where ${t.orders.status} in ('shipped','in_transit'))::int`,
      delivered: sql<number>`count(*) filter (where ${t.orders.status} = 'delivered')::int`,
      returned: sql<number>`count(*) filter (where ${t.orders.status} in ('returned','failed'))::int`,
    })
    .from(t.orders)
    .where(and(range, sql`${t.orders.carrier} is not null`))
    .groupBy(t.orders.carrier)
    .orderBy(sql`2 desc`);

  const bySource = await db
    .select({
      source: sql<string>`coalesce(nullif(${t.orders.source}, ''), 'مباشر')`,
      orders: sql<number>`count(*)::int`,
      confirmed: sql<number>`count(*) filter (where ${t.orders.confirmedAt} is not null)::int`,
      delivered: sql<number>`count(*) filter (where ${t.orders.status} = 'delivered')::int`,
    })
    .from(t.orders)
    .where(range)
    .groupBy(sql`1`)
    .orderBy(sql`2 desc`)
    .limit(10);

  const [abandoned] = await db
    .select({
      total: sql<number>`count(*)::int`,
      recovered: sql<number>`count(*) filter (where ${t.abandonedCarts.recoveredOrderId} is not null)::int`,
    })
    .from(t.abandonedCarts)
    .where(and(gte(t.abandonedCarts.createdAt, start), lte(t.abandonedCarts.createdAt, end)));

  const shippedBase = totals.delivered + totals.returned;
  return {
    from: start.toISOString(),
    to: end.toISOString(),
    totals: {
      ...totals,
      confirmationRate: totals.orders ? totals.confirmed / totals.orders : 0,
      deliveryRate: shippedBase ? totals.delivered / shippedBase : 0,
    },
    daily,
    topProducts,
    topWilayas,
    byCarrier,
    bySource,
    abandoned,
  };
}
