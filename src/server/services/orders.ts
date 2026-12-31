import { and, count, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db, t } from "@/db";
import type { Offer } from "@/db/schema";
import { normalizePhone, PHONE_RE } from "@/lib/format";
import * as ecotrack from "./ecotrack";
import { screenOrder } from "./fraud";
import { CARRIERS, ORDER_STATUSES, STATUS_LABELS, STOCK_HOLDING, TRANSITIONS, type OrderStatus } from "@/lib/status";
import { ApiError, badRequest, conflict, notFound } from "../errors";
import { shippingPrice } from "./locations";
import { createParcel, INTEGRATED, isEnabled, trackParcels, type TrackResult } from "./carriers";
import { getIntegrations, updateIntegrations } from "./integrations";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// ---------- pricing ----------
/** Price for a quantity: an exact-quantity offer wins, otherwise unit price x quantity. */
export function priceFor(unitPrice: number, offers: Offer[], qty: number) {
  const offer = offers.find((o) => o.qty === qty);
  if (offer) return { total: offer.price, label: offer.label ?? `${qty} قطع`, offer };
  return { total: unitPrice * qty, label: null, offer: null };
}

const phoneSchema = z
  .string()
  .transform(normalizePhone)
  .refine((p) => PHONE_RE.test(p), "رقم الهاتف غير صحيح (مثال: 0550123456)");

export const checkoutInput = z.object({
  productId: z.number().int(),
  quantity: z.number().int().min(1).max(50).default(1),
  customerName: z.string().trim().min(2, "الاسم قصير جدا").max(120),
  phone: phoneSchema,
  wilayaCode: z.number().int().min(1).max(69),
  communeId: z.number().int().nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  deliveryType: z.enum(["home", "desk"]).default("home"),
  customerNote: z.string().max(500).nullable().optional(),
  landingPageId: z.number().int().nullable().optional(),
  source: z.string().max(120).nullable().optional(),
  draftToken: z.string().max(100).nullable().optional(),
  /** Hidden honeypot field: real visitors leave it empty. */
  website: z.string().max(200).optional(),
  /** Milliseconds between showing the form and submitting it. */
  elapsedMs: z.number().int().min(0).max(86_400_000).nullable().optional(),
});
export type CheckoutInput = z.infer<typeof checkoutInput>;

export const quoteInput = z.object({
  productId: z.number().int(),
  quantity: z.number().int().min(1).max(50).default(1),
  wilayaCode: z.number().int(),
  communeId: z.number().int().nullable().optional(),
  deliveryType: z.enum(["home", "desk"]).default("home"),
  landingPageId: z.number().int().nullable().optional(),
});

async function loadSellable(productId: number, landingPageId?: number | null) {
  const [p] = await db.select().from(t.products).where(eq(t.products.id, productId));
  if (!p || !p.active) throw badRequest("المنتج غير متوفر");
  let offers = p.offers;
  if (landingPageId) {
    const [lp] = await db.select().from(t.landingPages).where(eq(t.landingPages.id, landingPageId));
    if (lp && lp.productId === p.id && lp.offers?.length) offers = lp.offers;
  }
  return { product: p, offers };
}

export async function quote(input: z.infer<typeof quoteInput>) {
  const { product, offers } = await loadSellable(input.productId, input.landingPageId);
  const { total: subtotal, label, offer } = priceFor(product.price, offers, input.quantity);
  const freeDesk = input.deliveryType === "desk" && !!offer?.freeDesk;
  const shipping = product.freeShipping || freeDesk ? 0 : await shippingPrice(input.wilayaCode, input.communeId, input.deliveryType);
  return { subtotal, shippingCost: shipping, total: subtotal + shipping, offerLabel: label };
}

// ---------- checkout ----------
const DUPLICATE_WINDOW_MIN = 30;

export async function createOrderFromCheckout(input: CheckoutInput, meta: { ip?: string | null; userAgent?: string | null }) {
  const { product, offers } = await loadSellable(input.productId, input.landingPageId);
  if (product.trackStock && product.stock < 1) throw conflict("نفدت الكمية من هذا المنتج");
  if (input.deliveryType === "home" && !input.address?.trim()) {
    // address is optional in the reference form, but home delivery needs something
    input.address = null;
  }

  // Duplicate protection: same phone + product within the window returns the existing order.
  const since = new Date(Date.now() - DUPLICATE_WINDOW_MIN * 60_000);
  const dup = await db
    .select({ id: t.orders.id, total: t.orders.total })
    .from(t.orders)
    .innerJoin(t.orderItems, eq(t.orderItems.orderId, t.orders.id))
    .where(and(eq(t.orders.phone, input.phone), eq(t.orderItems.productId, product.id), gte(t.orders.createdAt, since)))
    .limit(1);
  if (dup[0]) return { id: dup[0].id, total: dup[0].total, duplicate: true, risk: 0 };

  // Bots fill the hidden field: pretend it worked, save nothing.
  if (input.website?.trim()) return { id: 0, total: 0, duplicate: true, risk: 100 };
  const risk = await screenOrder({ phone: input.phone, customerName: input.customerName, ip: meta.ip ?? null, userAgent: meta.userAgent ?? null, elapsedMs: input.elapsedMs });

  const { total: subtotal, label, offer } = priceFor(product.price, offers, input.quantity);
  const freeDesk = input.deliveryType === "desk" && !!offer?.freeDesk;
  const shipping = product.freeShipping || freeDesk ? 0 : await shippingPrice(input.wilayaCode, input.communeId, input.deliveryType);
  const total = subtotal + shipping;

  const order = await db.transaction(async (tx) => {
    const [o] = await tx
      .insert(t.orders)
      .values({
        customerName: input.customerName,
        phone: input.phone,
        wilayaCode: input.wilayaCode,
        communeId: input.communeId ?? null,
        address: input.address ?? null,
        deliveryType: input.deliveryType,
        subtotal,
        shippingCost: shipping,
        total,
        customerNote: input.customerNote ?? null,
        landingPageId: input.landingPageId ?? null,
        source: input.source ?? null,
        ip: meta.ip ?? null,
        userAgent: meta.userAgent?.slice(0, 300) ?? null,
        riskScore: risk.score,
        riskReasons: risk.reasons,
      })
      .returning();
    await tx.insert(t.orderItems).values({
      orderId: o.id,
      productId: product.id,
      productName: product.name,
      quantity: input.quantity,
      unitPrice: Math.round(subtotal / input.quantity),
      lineTotal: subtotal,
      offerLabel: label,
    });
    await tx.insert(t.orderEvents).values({ orderId: o.id, toStatus: "pending", message: "طلب جديد من المتجر" });
    // Mark the abandoned cart as recovered
    if (input.draftToken) {
      await tx
        .update(t.abandonedCarts)
        .set({ recoveredOrderId: o.id, updatedAt: new Date() })
        .where(eq(t.abandonedCarts.token, input.draftToken));
    }
    await tx
      .update(t.abandonedCarts)
      .set({ recoveredOrderId: o.id, updatedAt: new Date() })
      .where(and(eq(t.abandonedCarts.phone, input.phone), eq(t.abandonedCarts.productId, product.id), sql`${t.abandonedCarts.recoveredOrderId} is null`));
    return o;
  });

  return { id: order.id, total: order.total, duplicate: false, risk: risk.score };
}

// ---------- abandoned carts ----------
export const draftInput = z.object({
  token: z.string().min(8).max(100),
  productId: z.number().int(),
  quantity: z.number().int().min(1).max(50).default(1),
  customerName: z.string().max(120).nullable().optional(),
  phone: z.string().max(30),
  wilayaCode: z.number().int().nullable().optional(),
  communeId: z.number().int().nullable().optional(),
  address: z.string().max(300).nullable().optional(),
  landingPageId: z.number().int().nullable().optional(),
});

/** Save or update a partly filled checkout form. Ignored until the phone looks valid. */
export async function saveDraft(input: z.infer<typeof draftInput>) {
  const phone = normalizePhone(input.phone);
  if (!PHONE_RE.test(phone)) return { saved: false };
  const values = {
    token: input.token,
    productId: input.productId,
    quantity: input.quantity,
    customerName: input.customerName ?? null,
    phone,
    wilayaCode: input.wilayaCode ?? null,
    communeId: input.communeId ?? null,
    address: input.address ?? null,
    landingPageId: input.landingPageId ?? null,
    updatedAt: new Date(),
  };
  await db
    .insert(t.abandonedCarts)
    .values(values)
    .onConflictDoUpdate({ target: t.abandonedCarts.token, set: values, where: sql`${t.abandonedCarts.recoveredOrderId} is null` });
  return { saved: true };
}

/** A draft counts as abandoned after this many minutes without an order. */
const ABANDON_AFTER_MIN = 15;

export async function listAbandoned(opts: { page?: number; limit?: number; includeContacted?: boolean }) {
  const limit = Math.min(opts.limit ?? 50, 200);
  const page = Math.max(opts.page ?? 1, 1);
  const conds: SQL[] = [
    sql`${t.abandonedCarts.recoveredOrderId} is null`,
    lte(t.abandonedCarts.updatedAt, new Date(Date.now() - ABANDON_AFTER_MIN * 60_000)),
  ];
  if (!opts.includeContacted) conds.push(eq(t.abandonedCarts.contacted, false));
  const where = and(...conds);
  const [items, [{ total }]] = await Promise.all([
    db
      .select({
        id: t.abandonedCarts.id,
        customerName: t.abandonedCarts.customerName,
        phone: t.abandonedCarts.phone,
        wilayaCode: t.abandonedCarts.wilayaCode,
        wilayaName: t.wilayas.nameAr,
        communeId: t.abandonedCarts.communeId,
        address: t.abandonedCarts.address,
        productId: t.abandonedCarts.productId,
        productName: t.products.name,
        quantity: t.abandonedCarts.quantity,
        contacted: t.abandonedCarts.contacted,
        createdAt: t.abandonedCarts.createdAt,
        updatedAt: t.abandonedCarts.updatedAt,
      })
      .from(t.abandonedCarts)
      .leftJoin(t.products, eq(t.products.id, t.abandonedCarts.productId))
      .leftJoin(t.wilayas, eq(t.wilayas.code, t.abandonedCarts.wilayaCode))
      .where(where)
      .orderBy(desc(t.abandonedCarts.updatedAt))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ total: count() }).from(t.abandonedCarts).where(where),
  ]);
  return { items, page, limit, total };
}

export async function markAbandonedContacted(id: number, contacted: boolean) {
  const [row] = await db.update(t.abandonedCarts).set({ contacted }).where(eq(t.abandonedCarts.id, id)).returning({ id: t.abandonedCarts.id });
  if (!row) throw notFound("السلة");
  return row;
}

export async function deleteAbandoned(id: number) {
  const [row] = await db.delete(t.abandonedCarts).where(eq(t.abandonedCarts.id, id)).returning({ id: t.abandonedCarts.id });
  if (!row) throw notFound("السلة");
  return row;
}

/** Turn an abandoned cart into a pending order (after a call, for example). */
export async function convertAbandoned(id: number, adminId: number) {
  const [cart] = await db.select().from(t.abandonedCarts).where(eq(t.abandonedCarts.id, id));
  if (!cart) throw notFound("السلة");
  if (cart.recoveredOrderId) throw conflict("تم تحويل هذه السلة إلى طلب من قبل");
  if (!cart.productId || !cart.wilayaCode) throw badRequest("السلة لا تحتوي على المنتج أو الولاية");
  const res = await createOrderFromCheckout(
    checkoutInput.parse({
      productId: cart.productId,
      quantity: cart.quantity,
      customerName: cart.customerName || "زبون",
      phone: cart.phone,
      wilayaCode: cart.wilayaCode,
      communeId: cart.communeId,
      address: cart.address,
      landingPageId: cart.landingPageId,
      source: "abandoned_cart",
      draftToken: cart.token,
    }),
    {},
  );
  await db.insert(t.orderEvents).values({ orderId: res.id, message: "تم إنشاؤه من سلة متروكة", adminId });
  return res;
}

// ---------- admin: list & read ----------
export const orderListQuery = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  q: z.string().optional(),
  wilayaCode: z.coerce.number().int().optional(),
  productId: z.coerce.number().int().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(50),
});

function orderFilters(f: Omit<z.infer<typeof orderListQuery>, "page" | "limit" | "status">) {
  const conds: SQL[] = [];
  if (f.q) {
    const q = f.q.trim();
    const asId = Number(q.replace(/^#/, ""));
    conds.push(
      or(
        ilike(t.orders.customerName, `%${q}%`),
        ilike(t.orders.phone, `%${normalizePhone(q)}%`),
        ilike(t.orders.trackingNumber, `%${q}%`),
        ...(Number.isInteger(asId) && asId > 0 ? [eq(t.orders.id, asId)] : []),
      )!,
    );
  }
  if (f.wilayaCode) conds.push(eq(t.orders.wilayaCode, f.wilayaCode));
  if (f.productId)
    conds.push(sql`exists (select 1 from ${t.orderItems} oi where oi.order_id = ${t.orders.id} and oi.product_id = ${f.productId})`);
  if (f.from) conds.push(gte(t.orders.createdAt, f.from));
  if (f.to) conds.push(lte(t.orders.createdAt, f.to));
  return conds;
}

const listCols = {
  id: t.orders.id,
  customerName: t.orders.customerName,
  phone: t.orders.phone,
  wilayaCode: t.orders.wilayaCode,
  wilayaName: t.wilayas.nameAr,
  communeName: t.communes.nameAr,
  address: t.orders.address,
  deliveryType: t.orders.deliveryType,
  subtotal: t.orders.subtotal,
  shippingCost: t.orders.shippingCost,
  total: t.orders.total,
  status: t.orders.status,
  carrier: t.orders.carrier,
  trackingNumber: t.orders.trackingNumber,
  carrierStatus: t.orders.carrierStatus,
  riskScore: t.orders.riskScore,
  riskReasons: t.orders.riskReasons,
  note: t.orders.note,
  callAttempts: t.orders.callAttempts,
  source: t.orders.source,
  sheetSyncedAt: t.orders.sheetSyncedAt,
  createdAt: t.orders.createdAt,
  products: sql<string>`(select string_agg(oi.product_name || ' ×' || oi.quantity, '، ') from ${t.orderItems} oi where oi.order_id = ${t.orders.id})`,
};

export async function listOrders(query: z.infer<typeof orderListQuery>) {
  const { page, limit, status, ...f } = query;
  const conds = orderFilters(f);
  if (status) conds.push(eq(t.orders.status, status));
  const where = conds.length ? and(...conds) : undefined;
  const [items, [{ total }]] = await Promise.all([
    db
      .select(listCols)
      .from(t.orders)
      .leftJoin(t.wilayas, eq(t.wilayas.code, t.orders.wilayaCode))
      .leftJoin(t.communes, eq(t.communes.id, t.orders.communeId))
      .where(where)
      .orderBy(desc(t.orders.createdAt))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ total: count() }).from(t.orders).where(where),
  ]);
  return { items, page, limit, total };
}

/** Number of orders per status, with the same filters as the list (minus status). */
export async function statusCounts(query: Partial<z.infer<typeof orderListQuery>> = {}) {
  const conds = orderFilters(query);
  const rows = await db
    .select({ status: t.orders.status, n: count() })
    .from(t.orders)
    .where(conds.length ? and(...conds) : undefined)
    .groupBy(t.orders.status);
  const out = Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0])) as Record<OrderStatus, number>;
  let all = 0;
  for (const r of rows) {
    out[r.status] = r.n;
    all += r.n;
  }
  return { ...out, all };
}

export async function getOrder(id: number) {
  const [o] = await db
    .select({
      ...listCols,
      communeId: t.orders.communeId,
      discount: t.orders.discount,
      customerNote: t.orders.customerNote,
      landingPageId: t.orders.landingPageId,
      ip: t.orders.ip,
      userAgent: t.orders.userAgent,
      confirmedAt: t.orders.confirmedAt,
      shippedAt: t.orders.shippedAt,
      updatedAt: t.orders.updatedAt,
    })
    .from(t.orders)
    .leftJoin(t.wilayas, eq(t.wilayas.code, t.orders.wilayaCode))
    .leftJoin(t.communes, eq(t.communes.id, t.orders.communeId))
    .where(eq(t.orders.id, id));
  if (!o) throw notFound("الطلب");
  const [items, events, previousOrders] = await Promise.all([
    db.select().from(t.orderItems).where(eq(t.orderItems.orderId, id)),
    db
      .select({
        id: t.orderEvents.id,
        fromStatus: t.orderEvents.fromStatus,
        toStatus: t.orderEvents.toStatus,
        message: t.orderEvents.message,
        adminName: t.admins.name,
        createdAt: t.orderEvents.createdAt,
      })
      .from(t.orderEvents)
      .leftJoin(t.admins, eq(t.admins.id, t.orderEvents.adminId))
      .where(eq(t.orderEvents.orderId, id))
      .orderBy(desc(t.orderEvents.createdAt)),
    db
      .select({ id: t.orders.id, status: t.orders.status, total: t.orders.total, createdAt: t.orders.createdAt })
      .from(t.orders)
      .where(and(eq(t.orders.phone, o.phone), sql`${t.orders.id} <> ${id}`))
      .orderBy(desc(t.orders.createdAt))
      .limit(20),
  ]);
  return { ...o, items, events, previousOrders };
}

// ---------- admin: edits ----------
export const orderPatch = z.object({
  customerName: z.string().trim().min(2).max(120).optional(),
  phone: phoneSchema.optional(),
  wilayaCode: z.number().int().optional(),
  communeId: z.number().int().nullable().optional(),
  address: z.string().max(300).nullable().optional(),
  deliveryType: z.enum(["home", "desk"]).optional(),
  note: z.string().max(1000).nullable().optional(),
  shippingCost: z.number().int().min(0).optional(),
  discount: z.number().int().min(0).optional(),
  items: z
    .array(z.object({ productId: z.number().int(), quantity: z.number().int().min(1).max(100), unitPrice: z.number().int().min(0).optional() }))
    .min(1)
    .optional(),
  recalculateShipping: z.boolean().optional(),
});

const LOCKED: OrderStatus[] = ["shipped", "in_transit", "delivered", "returned"];

export async function updateOrder(id: number, patch: z.infer<typeof orderPatch>, adminId: number) {
  return db.transaction(async (tx) => {
    const [o] = await tx.select().from(t.orders).where(eq(t.orders.id, id)).for("update");
    if (!o) throw notFound("الطلب");
    const touchesContent = Object.keys(patch).some((k) => k !== "note");
    if (touchesContent && LOCKED.includes(o.status)) throw conflict("لا يمكن تعديل طلب تم إرساله لشركة الشحن");
    if (patch.items && o.stockReserved) throw conflict("أرجع الطلب إلى قيد الانتظار قبل تعديل المنتجات");

    let subtotal = o.subtotal;
    if (patch.items) {
      const prods = await tx.select().from(t.products).where(inArray(t.products.id, patch.items.map((i) => i.productId)));
      await tx.delete(t.orderItems).where(eq(t.orderItems.orderId, id));
      subtotal = 0;
      for (const it of patch.items) {
        const p = prods.find((x) => x.id === it.productId);
        if (!p) throw badRequest(`المنتج ${it.productId} غير موجود`);
        const priced = it.unitPrice != null ? { total: it.unitPrice * it.quantity, label: null } : priceFor(p.price, p.offers, it.quantity);
        subtotal += priced.total;
        await tx.insert(t.orderItems).values({
          orderId: id,
          productId: p.id,
          productName: p.name,
          quantity: it.quantity,
          unitPrice: Math.round(priced.total / it.quantity),
          lineTotal: priced.total,
          offerLabel: priced.label,
        });
      }
    }
    const wilayaCode = patch.wilayaCode ?? o.wilayaCode;
    const communeId = patch.communeId !== undefined ? patch.communeId : o.communeId;
    const deliveryType = patch.deliveryType ?? o.deliveryType;
    let shippingCost = patch.shippingCost ?? o.shippingCost;
    const locationChanged = patch.wilayaCode !== undefined || patch.communeId !== undefined || patch.deliveryType !== undefined;
    if (patch.shippingCost === undefined && (patch.recalculateShipping || locationChanged)) {
      shippingCost = await shippingPrice(wilayaCode, communeId, deliveryType);
    }
    const discount = patch.discount ?? o.discount;
    const { items: _items, recalculateShipping: _r, ...fields } = patch;
    void _items;
    void _r;
    const [row] = await tx
      .update(t.orders)
      .set({ ...fields, subtotal, shippingCost, discount, total: Math.max(subtotal + shippingCost - discount, 0), updatedAt: new Date() })
      .where(eq(t.orders.id, id))
      .returning();
    await tx.insert(t.orderEvents).values({ orderId: id, message: "تم تعديل الطلب", adminId });
    return row;
  });
}

async function applyStock(tx: Tx, orderId: number, direction: -1 | 1) {
  const items = await tx.select().from(t.orderItems).where(eq(t.orderItems.orderId, orderId));
  for (const it of items) {
    if (!it.productId) continue;
    const [p] = await tx.select().from(t.products).where(eq(t.products.id, it.productId)).for("update");
    if (!p || !p.trackStock) continue;
    if (direction === -1 && p.stock < it.quantity) {
      throw conflict(`المخزون غير كاف للمنتج "${p.name}" (المتوفر: ${p.stock})`);
    }
    await tx
      .update(t.products)
      .set({ stock: p.stock + direction * it.quantity, updatedAt: new Date() })
      .where(eq(t.products.id, p.id));
  }
}

/** Core status change used by single, bulk and API calls. Enforces the transition rules and stock. */
async function transition(
  tx: Tx,
  id: number,
  to: OrderStatus,
  opts: { adminId?: number; note?: string; force?: boolean; extra?: Partial<typeof t.orders.$inferInsert> },
) {
  const [o] = await tx.select().from(t.orders).where(eq(t.orders.id, id)).for("update");
  if (!o) throw notFound("الطلب");
  if (o.status === to && to !== "callback") return o;
  if (!opts.force && !TRANSITIONS[o.status].includes(to)) {
    throw new ApiError(
      409,
      "invalid_transition",
      `لا يمكن نقل الطلب من "${STATUS_LABELS[o.status]}" إلى "${STATUS_LABELS[to]}"`,
    );
  }
  const holdsNow = STOCK_HOLDING.includes(to);
  let stockReserved = o.stockReserved;
  if (holdsNow && !o.stockReserved) {
    await applyStock(tx, id, -1);
    stockReserved = true;
  } else if (!holdsNow && o.stockReserved) {
    await applyStock(tx, id, 1);
    stockReserved = false;
  }
  const now = new Date();
  const [row] = await tx
    .update(t.orders)
    .set({
      status: to,
      stockReserved,
      updatedAt: now,
      ...(to === "confirmed" ? { confirmedAt: now } : {}),
      ...(to === "callback" ? { callAttempts: o.callAttempts + 1 } : {}),
      ...opts.extra,
    })
    .where(eq(t.orders.id, id))
    .returning();
  await tx.insert(t.orderEvents).values({ orderId: id, fromStatus: o.status, toStatus: to, message: opts.note ?? null, adminId: opts.adminId });
  return row;
}

export const statusInput = z.object({
  status: z.enum(ORDER_STATUSES).refine((s) => s !== "shipped", "استعمل إجراء الإرسال لشركة الشحن"),
  note: z.string().max(500).optional(),
});

export async function changeStatus(id: number, to: OrderStatus, adminId: number, note?: string) {
  if (to === "shipped") throw badRequest("استعمل إجراء الإرسال لشركة الشحن");
  return db.transaction((tx) => transition(tx, id, to, { adminId, note }));
}

export const shipInput = z.object({
  carrier: z.string().min(1).max(50),
  trackingNumber: z.string().max(100).optional(),
});

/**
 * Send to a shipping company. Only confirmed orders can be shipped.
 * When the company is connected (Admin → Shipping companies) and no tracking number
 * is given, the parcel is created through its API and the tracking number saved.
 */
export async function shipOrder(id: number, input: z.infer<typeof shipInput>, adminId: number) {
  const [o] = await db
    .select({
      status: t.orders.status,
      customerName: t.orders.customerName,
      phone: t.orders.phone,
      wilayaCode: t.orders.wilayaCode,
      address: t.orders.address,
      deliveryType: t.orders.deliveryType,
      total: t.orders.total,
      shippingCost: t.orders.shippingCost,
      customerNote: t.orders.customerNote,
      wilayaNameFr: t.wilayas.nameFr,
      communeNameFr: t.communes.nameFr,
    })
    .from(t.orders)
    .innerJoin(t.wilayas, eq(t.wilayas.code, t.orders.wilayaCode))
    .leftJoin(t.communes, eq(t.communes.id, t.orders.communeId))
    .where(eq(t.orders.id, id));
  if (!o) throw notFound("الطلب");
  if (o.status !== "confirmed") {
    throw new ApiError(409, "not_confirmed", `الطلب #${id} غير مؤكد، لا يمكن إرساله لشركة الشحن`);
  }

  let trackingNumber = input.trackingNumber?.trim() || undefined;
  let viaApi = false;
  if (!trackingNumber) {
    const cfg = await getIntegrations();
    if (isEnabled(cfg, input.carrier)) {
      const items = await db.select({ name: t.orderItems.productName, qty: t.orderItems.quantity }).from(t.orderItems).where(eq(t.orderItems.orderId, id));
      const [from] = await db.select({ nameFr: t.wilayas.nameFr }).from(t.wilayas).where(eq(t.wilayas.code, cfg.carriers.yalidine.fromWilaya));
      trackingNumber = await createParcel(
        cfg,
        input.carrier,
        {
          orderId: id,
          customerName: o.customerName,
          phone: o.phone,
          wilayaCode: o.wilayaCode,
          wilayaNameFr: o.wilayaNameFr,
          communeNameFr: o.communeNameFr ?? o.wilayaNameFr,
          address: o.address,
          deliveryType: o.deliveryType,
          total: o.total,
          freeShipping: o.shippingCost === 0,
          products: items.map((i) => `${i.name} x${i.qty}`).join(" + ").slice(0, 250),
          quantity: items.reduce((n, i) => n + i.qty, 0),
          note: o.customerNote,
        },
        from?.nameFr ?? "Alger",
      );
      viaApi = true;
    }
  }

  const label = CARRIERS.find((c) => c.id === input.carrier)?.name ?? input.carrier;
  return db.transaction(async (tx) => {
    const row = await transition(tx, id, "shipped", {
      adminId,
      force: true,
      note: `أرسل إلى ${label}${trackingNumber ? ` (${trackingNumber})` : ""}${viaApi ? " عبر API" : ""}`,
      extra: { carrier: input.carrier, trackingNumber: trackingNumber ?? null, shippedAt: new Date(), carrierStatus: null, carrierSyncedAt: null },
    });
    if (row.status !== "shipped") throw new ApiError(409, "not_confirmed", `الطلب #${id} غير مؤكد، لا يمكن إرساله لشركة الشحن`);
    return row;
  });
}

// ---------- shipping company actions on a sent parcel ----------
export const carrierActionInput = z.object({ action: z.enum(["validate", "return", "delete", "history"]) });

async function parcelOf(id: number) {
  const [o] = await db
    .select({ status: t.orders.status, carrier: t.orders.carrier, trackingNumber: t.orders.trackingNumber })
    .from(t.orders)
    .where(eq(t.orders.id, id));
  if (!o) throw notFound("الطلب");
  if (!o.trackingNumber) throw new ApiError(409, "no_tracking", "هذا الطلب ليس له رقم تتبع");
  const cfg = await getIntegrations();
  if (o.carrier !== "dhd" || !isEnabled(cfg, "dhd")) throw new ApiError(409, "carrier_not_connected", "هذه العملية متاحة فقط للطرود المرسلة عبر DHD (ECOTRACK) المربوطة");
  return { o, cfg: cfg.carriers.dhd, tracking: o.trackingNumber };
}

/**
 * validate: send to pickup. return: ask the carrier to return the parcel.
 * delete: cancel a parcel not picked up yet and put the order back to "confirmed".
 * history: status timeline from the carrier.
 */
export async function carrierAction(id: number, action: z.infer<typeof carrierActionInput>["action"], adminId: number) {
  const { cfg, tracking } = await parcelOf(id);
  if (action === "history") return { items: await ecotrack.history(cfg, tracking) };
  if (action === "validate") {
    await ecotrack.shipOrder(cfg, tracking);
    await db.insert(t.orderEvents).values({ orderId: id, message: `تم تأكيد الطرد ${tracking} وطلب الاستلام من DHD`, adminId });
    return { ok: true };
  }
  if (action === "return") {
    await ecotrack.askReturn(cfg, tracking);
    await db.insert(t.orderEvents).values({ orderId: id, message: `طلب إرجاع الطرد ${tracking} من DHD`, adminId });
    return { ok: true };
  }
  await ecotrack.deleteOrder(cfg, tracking);
  return db.transaction((tx) =>
    transition(tx, id, "confirmed", {
      adminId,
      force: true,
      note: `أُلغي الطرد ${tracking} من DHD، رجع الطلب إلى مؤكد`,
      extra: { carrier: null, trackingNumber: null, shippedAt: null, carrierStatus: null, carrierSyncedAt: null },
    }),
  );
}

export async function parcelLabel(id: number) {
  const { cfg, tracking } = await parcelOf(id);
  const res = await ecotrack.label(cfg, tracking);
  return new Response(res.body, {
    headers: { "Content-Type": res.headers.get("content-type") ?? "application/pdf", "Content-Disposition": `inline; filename="label-${tracking}.pdf"` },
  });
}

// ---------- shipment tracking ----------
const TRACKED: OrderStatus[] = ["shipped", "in_transit"];
const STATE_TO_STATUS: Record<string, OrderStatus | null> = { in_transit: "in_transit", delivered: "delivered", returned: "returned", failed: "failed", pending: null };

/**
 * Ask each connected shipping company for the latest status of every shipped order
 * and move orders forward (in transit, delivered, returned, failed).
 */
export async function syncShipments(opts: { onlyIfOlderThanMin?: number } = {}) {
  const cfg = await getIntegrations();
  if (opts.onlyIfOlderThanMin && cfg.lastTrackingSync && Date.now() - Date.parse(cfg.lastTrackingSync) < opts.onlyIfOlderThanMin * 60_000) {
    return { skipped: true, checked: 0, updated: 0, errors: [] as string[] };
  }
  await updateIntegrations({ lastTrackingSync: new Date().toISOString() });

  const rows = await db
    .select({ id: t.orders.id, status: t.orders.status, carrier: t.orders.carrier, trackingNumber: t.orders.trackingNumber, carrierStatus: t.orders.carrierStatus })
    .from(t.orders)
    .where(and(inArray(t.orders.status, TRACKED), sql`${t.orders.trackingNumber} is not null`, inArray(t.orders.carrier, INTEGRATED)))
    .orderBy(sql`${t.orders.carrierSyncedAt} asc nulls first`)
    .limit(500);

  let updated = 0;
  const errors: string[] = [];
  for (const carrier of INTEGRATED) {
    const mine = rows.filter((r) => r.carrier === carrier);
    if (!mine.length || !isEnabled(cfg, carrier)) continue;
    let results: TrackResult[];
    try {
      results = await trackParcels(cfg, carrier, mine.map((r) => r.trackingNumber!));
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
      continue;
    }
    const byTracking = new Map(results.map((r) => [r.tracking.toUpperCase(), r]));
    for (const r of mine) {
      const res = byTracking.get(r.trackingNumber!.toUpperCase());
      if (!res) continue;
      const next = STATE_TO_STATUS[res.state];
      const now = new Date();
      if (next && next !== r.status && TRANSITIONS[r.status].includes(next)) {
        await db.transaction((tx) =>
          transition(tx, r.id, next, { note: `تحديث تلقائي من شركة الشحن: ${res.raw}`, extra: { carrierStatus: res.raw, carrierSyncedAt: now } }),
        );
        updated++;
      } else {
        await db.update(t.orders).set({ carrierStatus: res.raw, carrierSyncedAt: now }).where(eq(t.orders.id, r.id));
      }
    }
  }
  return { skipped: false, checked: rows.length, updated, errors };
}

export const bulkInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status"), ids: z.array(z.number().int()).min(1).max(500), status: statusInput.shape.status, note: z.string().optional() }),
  z.object({ action: z.literal("ship"), ids: z.array(z.number().int()).min(1).max(500), carrier: z.string().min(1) }),
  z.object({ action: z.literal("delete"), ids: z.array(z.number().int()).min(1).max(500) }),
]);

/** Bulk actions run one order at a time so one failure does not block the rest. */
export async function bulkAction(input: z.infer<typeof bulkInput>, adminId: number) {
  const results: { id: number; ok: boolean; error?: string }[] = [];
  for (const id of input.ids) {
    try {
      if (input.action === "status") await changeStatus(id, input.status, adminId, input.note);
      else if (input.action === "ship") await shipOrder(id, { carrier: input.carrier }, adminId);
      else await deleteOrder(id);
      results.push({ id, ok: true });
    } catch (e) {
      results.push({ id, ok: false, error: e instanceof Error ? e.message : "خطأ" });
    }
  }
  return { ok: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, results };
}

export async function deleteOrder(id: number) {
  return db.transaction(async (tx) => {
    const [o] = await tx.select().from(t.orders).where(eq(t.orders.id, id)).for("update");
    if (!o) throw notFound("الطلب");
    if (LOCKED.includes(o.status)) throw conflict("لا يمكن حذف طلب تم إرساله لشركة الشحن");
    if (o.stockReserved) await applyStock(tx, id, 1);
    await tx.delete(t.orders).where(eq(t.orders.id, id));
    return { id };
  });
}

export const manualOrderInput = checkoutInput.omit({ draftToken: true, landingPageId: true }).extend({
  shippingCost: z.number().int().min(0).optional(),
  note: z.string().max(1000).nullable().optional(),
});

/** Create an order from the admin panel (phone orders, WhatsApp...). */
export async function createManualOrder(input: z.infer<typeof manualOrderInput>, adminId: number) {
  const res = await createOrderFromCheckout({ ...input, source: input.source ?? "admin" }, {});
  if (input.shippingCost != null || input.note) {
    await updateOrder(res.id, { ...(input.shippingCost != null ? { shippingCost: input.shippingCost } : {}), note: input.note ?? null }, adminId);
  }
  return res;
}

// ---------- export ----------
function csvCell(v: unknown) {
  const s = v == null ? "" : v instanceof Date ? v.toISOString() : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function exportOrdersCsv(query: z.infer<typeof orderListQuery>, ids?: number[]) {
  const { status, ...f } = query;
  const conds = orderFilters(f);
  if (status) conds.push(eq(t.orders.status, status));
  if (ids?.length) conds.push(inArray(t.orders.id, ids));
  const rows = await db
    .select(listCols)
    .from(t.orders)
    .leftJoin(t.wilayas, eq(t.wilayas.code, t.orders.wilayaCode))
    .leftJoin(t.communes, eq(t.communes.id, t.orders.communeId))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(t.orders.createdAt))
    .limit(10000);
  const header = ["id", "date", "name", "phone", "wilaya_code", "wilaya", "commune", "address", "delivery", "products", "subtotal", "shipping", "total", "status", "carrier", "tracking", "note"];
  const lines = rows.map((r) =>
    [r.id, r.createdAt, r.customerName, r.phone, r.wilayaCode, r.wilayaName, r.communeName, r.address, r.deliveryType, r.products, r.subtotal, r.shippingCost, r.total, STATUS_LABELS[r.status], r.carrier, r.trackingNumber, r.note]
      .map(csvCell)
      .join(","),
  );
  return "﻿" + [header.join(","), ...lines].join("\n");
}
