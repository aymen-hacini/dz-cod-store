import { and, asc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { badRequest, notFound } from "../errors";

export async function listWilayas(includeInactive = false) {
  const rows = await db
    .select()
    .from(t.wilayas)
    .where(includeInactive ? undefined : eq(t.wilayas.active, true))
    .orderBy(asc(t.wilayas.code));
  return rows;
}

export async function listCommunes(wilayaCode: number, includeInactive = false) {
  return db
    .select()
    .from(t.communes)
    .where(
      includeInactive
        ? eq(t.communes.wilayaCode, wilayaCode)
        : and(eq(t.communes.wilayaCode, wilayaCode), eq(t.communes.active, true)),
    )
    .orderBy(asc(t.communes.nameAr));
}

export type DeliveryType = "home" | "desk";

/** Shipping price for a destination. Commune override applies to home delivery only. */
export async function shippingPrice(wilayaCode: number, communeId: number | null | undefined, type: DeliveryType) {
  const [w] = await db.select().from(t.wilayas).where(eq(t.wilayas.code, wilayaCode)).limit(1);
  if (!w || !w.active) throw badRequest("التوصيل غير متوفر لهذه الولاية");
  if (type === "desk" && !w.deskAvailable) throw badRequest("التوصيل للمكتب غير متوفر لهذه الولاية");
  let price = type === "home" ? w.homePrice : w.deskPrice;
  if (communeId) {
    const [c] = await db.select().from(t.communes).where(eq(t.communes.id, communeId)).limit(1);
    if (!c || c.wilayaCode !== wilayaCode) throw badRequest("البلدية لا تنتمي لهذه الولاية");
    if (!c.active) throw badRequest("التوصيل غير متوفر لهذه البلدية");
    if (type === "home" && c.homePrice != null) price = c.homePrice;
  }
  return price;
}

export async function updateWilaya(
  code: number,
  patch: Partial<{ homePrice: number; deskPrice: number; deskAvailable: boolean; active: boolean }>,
) {
  const [row] = await db.update(t.wilayas).set(patch).where(eq(t.wilayas.code, code)).returning();
  if (!row) throw notFound("الولاية");
  return row;
}

export async function updateCommune(id: number, patch: Partial<{ homePrice: number | null; active: boolean }>) {
  const [row] = await db.update(t.communes).set(patch).where(eq(t.communes.id, id)).returning();
  if (!row) throw notFound("البلدية");
  return row;
}

/** Set the same prices on many wilayas at once. */
export async function bulkUpdateWilayas(
  items: { code: number; homePrice?: number; deskPrice?: number; deskAvailable?: boolean; active?: boolean }[],
) {
  return db.transaction(async (tx) => {
    for (const { code, ...patch } of items) {
      if (Object.keys(patch).length) await tx.update(t.wilayas).set(patch).where(eq(t.wilayas.code, code));
    }
    return { updated: items.length };
  });
}
