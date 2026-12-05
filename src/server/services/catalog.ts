import { and, asc, desc, eq, ilike, or, sql, count, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, t } from "@/db";
import { slugify } from "@/lib/format";
import { conflict, notFound } from "../errors";

// ---------- schemas ----------
const offer = z.object({
  qty: z.number().int().min(1),
  price: z.number().int().min(0),
  label: z.string().max(80).optional(),
  best: z.boolean().optional(),
  freeDesk: z.boolean().optional(),
});

const tok = z.string().trim().max(600).optional();
/** Per product / landing page pixels. Empty fields fall back to the store-wide pixels. */
export const pixelConfig = z.object({
  metaPixelId: z.string().trim().regex(/^\d*$/, "رقم بكسل ميتا أرقام فقط").max(30).optional(),
  metaToken: tok,
  metaTestCode: z.string().trim().max(40).optional(),
  tiktokPixelId: z.string().trim().regex(/^[A-Z0-9]*$/i, "معرف بكسل تيك توك غير صالح").max(40).optional(),
  tiktokToken: tok,
  tiktokTestCode: z.string().trim().max(40).optional(),
});

const short = (n: number) => z.string().trim().max(n);
export const landingContent = z.object({
  subheadline: short(400).optional(),
  hook: short(600).optional(),
  benefits: z.array(z.object({ title: short(120), text: short(400) })).max(12).optional(),
  problem: short(1200).optional(),
  solution: short(1200).optional(),
  howToUse: z.array(short(300)).max(10).optional(),
  reviews: z.array(z.object({ name: short(60), wilaya: short(60), text: short(500) })).max(10).optional(),
  faq: z.array(z.object({ q: short(200), a: short(600) })).max(15).optional(),
  guarantee: short(400).optional(),
  urgency: short(300).optional(),
  cta: short(80).optional(),
});

export const productInput = z.object({
  name: z.string().min(1).max(200),
  slug: z.string().max(200).optional(),
  categoryId: z.number().int().nullable().optional(),
  shortDescription: z.string().max(500).nullable().optional(),
  description: z.string().nullable().optional(),
  price: z.number().int().min(0),
  comparePrice: z.number().int().min(0).nullable().optional(),
  cost: z.number().int().min(0).nullable().optional(),
  sku: z.string().max(100).nullable().optional(),
  stock: z.number().int().min(0).optional(),
  trackStock: z.boolean().optional(),
  images: z.array(z.string()).optional(),
  contentImages: z.array(z.string()).optional(),
  offers: z.array(offer).optional(),
  freeShipping: z.boolean().optional(),
  featured: z.boolean().optional(),
  active: z.boolean().optional(),
  pixels: pixelConfig.optional(),
});
export const productPatch = productInput.partial();

export const categoryInput = z.object({
  name: z.string().min(1).max(120),
  slug: z.string().max(120).optional(),
  image: z.string().nullable().optional(),
  sort: z.number().int().optional(),
  active: z.boolean().optional(),
});

export const bannerInput = z.object({
  title: z.string().max(200).nullable().optional(),
  image: z.string().min(1),
  mobileImage: z.string().nullable().optional(),
  link: z.string().nullable().optional(),
  sort: z.number().int().optional(),
  active: z.boolean().optional(),
});

export const landingInput = z.object({
  title: z.string().min(1).max(200),
  slug: z.string().max(200).optional(),
  productId: z.number().int(),
  headline: z.string().max(300).nullable().optional(),
  images: z.array(z.string()).optional(),
  offers: z.array(offer).nullable().optional(),
  content: landingContent.optional(),
  pixels: pixelConfig.optional(),
  active: z.boolean().optional(),
});

function uniqueViolation(e: unknown) {
  return typeof e === "object" && e !== null && "code" in e && (e as { code: string }).code === "23505";
}

// ---------- public reads ----------
export type PublicProduct = Awaited<ReturnType<typeof getProductBySlug>>;

const publicProductCols = {
  id: t.products.id,
  name: t.products.name,
  slug: t.products.slug,
  categoryId: t.products.categoryId,
  shortDescription: t.products.shortDescription,
  description: t.products.description,
  price: t.products.price,
  comparePrice: t.products.comparePrice,
  images: t.products.images,
  contentImages: t.products.contentImages,
  offers: t.products.offers,
  freeShipping: t.products.freeShipping,
  featured: t.products.featured,
  inStock: sql<boolean>`(not ${t.products.trackStock} or ${t.products.stock} > 0)`,
};

export async function listPublicProducts(opts: {
  categorySlug?: string;
  featured?: boolean;
  q?: string;
  page?: number;
  limit?: number;
}) {
  const limit = Math.min(opts.limit ?? 24, 100);
  const page = Math.max(opts.page ?? 1, 1);
  const conds = [eq(t.products.active, true)];
  if (opts.featured) conds.push(eq(t.products.featured, true));
  if (opts.q) conds.push(ilike(t.products.name, `%${opts.q}%`));
  if (opts.categorySlug) {
    const [cat] = await db.select({ id: t.categories.id }).from(t.categories).where(eq(t.categories.slug, opts.categorySlug));
    if (!cat) return { items: [], page, limit, total: 0 };
    conds.push(eq(t.products.categoryId, cat.id));
  }
  const where = and(...conds);
  const [items, [{ total }]] = await Promise.all([
    db.select(publicProductCols).from(t.products).where(where).orderBy(desc(t.products.createdAt)).limit(limit).offset((page - 1) * limit),
    db.select({ total: count() }).from(t.products).where(where),
  ]);
  return { items, page, limit, total };
}

export async function getProductBySlug(slug: string) {
  const [p] = await db
    .select(publicProductCols)
    .from(t.products)
    .where(and(eq(t.products.slug, slug), eq(t.products.active, true)))
    .limit(1);
  if (!p) throw notFound("المنتج");
  return p;
}

export async function listPublicCategories() {
  return db
    .select({ id: t.categories.id, name: t.categories.name, slug: t.categories.slug, image: t.categories.image })
    .from(t.categories)
    .where(eq(t.categories.active, true))
    .orderBy(asc(t.categories.sort), asc(t.categories.name));
}

export async function getCategoryBySlug(slug: string) {
  const [c] = await db.select().from(t.categories).where(and(eq(t.categories.slug, slug), eq(t.categories.active, true)));
  if (!c) throw notFound("التصنيف");
  return c;
}

export async function listPublicBanners() {
  return db
    .select({ id: t.banners.id, title: t.banners.title, image: t.banners.image, mobileImage: t.banners.mobileImage, link: t.banners.link })
    .from(t.banners)
    .where(eq(t.banners.active, true))
    .orderBy(asc(t.banners.sort));
}

export async function getLandingBySlug(slug: string) {
  const [lp] = await db
    .select()
    .from(t.landingPages)
    .where(and(eq(t.landingPages.slug, slug), eq(t.landingPages.active, true)))
    .limit(1);
  if (!lp) throw notFound("الصفحة");
  const [product] = await db
    .select(publicProductCols)
    .from(t.products)
    .where(and(eq(t.products.id, lp.productId), eq(t.products.active, true)));
  if (!product) throw notFound("المنتج");
  return {
    id: lp.id,
    slug: lp.slug,
    title: lp.title,
    headline: lp.headline,
    content: lp.content,
    images: lp.images.length ? lp.images : product.contentImages.length ? product.contentImages : product.images,
    product: { ...product, offers: lp.offers?.length ? lp.offers : product.offers },
  };
}

// ---------- admin: products ----------
export async function adminListProducts(opts: { q?: string; categoryId?: number; page?: number; limit?: number; lowStock?: boolean }) {
  const limit = Math.min(opts.limit ?? 50, 200);
  const page = Math.max(opts.page ?? 1, 1);
  const conds = [];
  if (opts.q) conds.push(or(ilike(t.products.name, `%${opts.q}%`), ilike(t.products.sku, `%${opts.q}%`)));
  if (opts.categoryId) conds.push(eq(t.products.categoryId, opts.categoryId));
  if (opts.lowStock) conds.push(sql`${t.products.trackStock} and ${t.products.stock} <= 5`);
  const where = conds.length ? and(...conds) : undefined;
  const [items, [{ total }]] = await Promise.all([
    db.select().from(t.products).where(where).orderBy(desc(t.products.createdAt)).limit(limit).offset((page - 1) * limit),
    db.select({ total: count() }).from(t.products).where(where),
  ]);
  return { items, page, limit, total };
}

export async function adminGetProduct(id: number) {
  const [p] = await db.select().from(t.products).where(eq(t.products.id, id));
  if (!p) throw notFound("المنتج");
  return p;
}

export async function createProduct(input: z.infer<typeof productInput>) {
  try {
    const [row] = await db
      .insert(t.products)
      .values({ ...input, slug: slugify(input.slug || input.name) })
      .returning();
    return row;
  } catch (e) {
    if (uniqueViolation(e)) throw conflict("الرابط (slug) مستخدم من قبل");
    throw e;
  }
}

export async function updateProduct(id: number, patch: z.infer<typeof productPatch>) {
  try {
    const [row] = await db
      .update(t.products)
      .set({ ...patch, ...(patch.slug ? { slug: slugify(patch.slug) } : {}), updatedAt: new Date() })
      .where(eq(t.products.id, id))
      .returning();
    if (!row) throw notFound("المنتج");
    return row;
  } catch (e) {
    if (uniqueViolation(e)) throw conflict("الرابط (slug) مستخدم من قبل");
    throw e;
  }
}

export async function deleteProduct(id: number) {
  const [row] = await db.delete(t.products).where(eq(t.products.id, id)).returning({ id: t.products.id });
  if (!row) throw notFound("المنتج");
  return row;
}

/** Set stock to a value, or adjust it by a delta. */
export async function adjustStock(id: number, opts: { set?: number; delta?: number }) {
  const value =
    opts.set != null ? sql`${opts.set}` : sql`greatest(${t.products.stock} + ${opts.delta ?? 0}, 0)`;
  const [row] = await db
    .update(t.products)
    .set({ stock: value, updatedAt: new Date() })
    .where(eq(t.products.id, id))
    .returning({ id: t.products.id, stock: t.products.stock });
  if (!row) throw notFound("المنتج");
  return row;
}

// ---------- admin: categories ----------
export async function adminListCategories() {
  return db
    .select({
      id: t.categories.id,
      name: t.categories.name,
      slug: t.categories.slug,
      image: t.categories.image,
      sort: t.categories.sort,
      active: t.categories.active,
      productCount: sql<number>`(select count(*)::int from ${t.products} where ${t.products.categoryId} = ${t.categories.id})`,
    })
    .from(t.categories)
    .orderBy(asc(t.categories.sort), asc(t.categories.name));
}

export async function createCategory(input: z.infer<typeof categoryInput>) {
  try {
    const [row] = await db.insert(t.categories).values({ ...input, slug: slugify(input.slug || input.name) }).returning();
    return row;
  } catch (e) {
    if (uniqueViolation(e)) throw conflict("الرابط (slug) مستخدم من قبل");
    throw e;
  }
}

export async function updateCategory(id: number, patch: Partial<z.infer<typeof categoryInput>>) {
  const [row] = await db
    .update(t.categories)
    .set({ ...patch, ...(patch.slug ? { slug: slugify(patch.slug) } : {}) })
    .where(eq(t.categories.id, id))
    .returning();
  if (!row) throw notFound("التصنيف");
  return row;
}

export async function deleteCategory(id: number) {
  const [row] = await db.delete(t.categories).where(eq(t.categories.id, id)).returning({ id: t.categories.id });
  if (!row) throw notFound("التصنيف");
  return row;
}

// ---------- admin: banners ----------
export const adminListBanners = () => db.select().from(t.banners).orderBy(asc(t.banners.sort));

export async function createBanner(input: z.infer<typeof bannerInput>) {
  const [row] = await db.insert(t.banners).values(input).returning();
  return row;
}
export async function updateBanner(id: number, patch: Partial<z.infer<typeof bannerInput>>) {
  const [row] = await db.update(t.banners).set(patch).where(eq(t.banners.id, id)).returning();
  if (!row) throw notFound("البانر");
  return row;
}
export async function deleteBanner(id: number) {
  const [row] = await db.delete(t.banners).where(eq(t.banners.id, id)).returning({ id: t.banners.id });
  if (!row) throw notFound("البانر");
  return row;
}

// ---------- admin: landing pages ----------
export async function adminListLandingPages() {
  return db
    .select({
      id: t.landingPages.id,
      slug: t.landingPages.slug,
      title: t.landingPages.title,
      productId: t.landingPages.productId,
      productName: t.products.name,
      active: t.landingPages.active,
      createdAt: t.landingPages.createdAt,
      orders: sql<number>`(select count(*)::int from ${t.orders} where ${t.orders.landingPageId} = ${t.landingPages.id})`,
    })
    .from(t.landingPages)
    .leftJoin(t.products, eq(t.products.id, t.landingPages.productId))
    .orderBy(desc(t.landingPages.createdAt));
}
export async function adminGetLandingPage(id: number) {
  const [row] = await db.select().from(t.landingPages).where(eq(t.landingPages.id, id));
  if (!row) throw notFound("الصفحة");
  return row;
}
export async function createLandingPage(input: z.infer<typeof landingInput>) {
  try {
    const [row] = await db.insert(t.landingPages).values({ ...input, slug: slugify(input.slug || input.title) }).returning();
    return row;
  } catch (e) {
    if (uniqueViolation(e)) throw conflict("الرابط (slug) مستخدم من قبل");
    throw e;
  }
}
export async function updateLandingPage(id: number, patch: Partial<z.infer<typeof landingInput>>) {
  const [row] = await db
    .update(t.landingPages)
    .set({ ...patch, ...(patch.slug ? { slug: slugify(patch.slug) } : {}), updatedAt: new Date() })
    .where(eq(t.landingPages.id, id))
    .returning();
  if (!row) throw notFound("الصفحة");
  return row;
}
export async function deleteLandingPage(id: number) {
  const [row] = await db.delete(t.landingPages).where(eq(t.landingPages.id, id)).returning({ id: t.landingPages.id });
  if (!row) throw notFound("الصفحة");
  return row;
}

export async function productsByIds(ids: number[]) {
  if (!ids.length) return [];
  return db.select().from(t.products).where(inArray(t.products.id, ids));
}
