import { unstable_cache } from "next/cache";
import { ApiError } from "../errors";
import { getSettings } from "./settings";
import {
  getCategoryBySlug,
  getLandingBySlug,
  getProductBySlug,
  listPublicBanners,
  listPublicCategories,
  listPublicProducts,
} from "./catalog";
import { formWilayas } from "@/lib/storefront";

/**
 * Storefront reads, kept in the shared Next.js data cache for 60s across all serverless instances.
 * Without this every page view opened its own database connections, and at busy evening hours the
 * Supabase session pooler (15 clients for the whole project) ran out and pages failed with
 * EMAXCONNSESSION. Any admin change clears the cache (see route() in src/server/http.ts), and the
 * checkout still checks stock against the database, so a stale "in stock" never lets an order through.
 */
export const STOREFRONT_TAG = "storefront";
const opts = { tags: [STOREFRONT_TAG], revalidate: 60 };

/** Not-found becomes null so it can be cached too; real errors still throw and are not cached. */
const orNull = async <T>(p: Promise<T>): Promise<T | null> => {
  try {
    return await p;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
};

export const cachedSettings = unstable_cache(() => getSettings(), ["sf-settings"], opts);
export const cachedCategories = unstable_cache(() => listPublicCategories(), ["sf-categories"], opts);
export const cachedBanners = unstable_cache(() => listPublicBanners(), ["sf-banners"], opts);
export const cachedFormWilayas = unstable_cache(() => formWilayas(), ["sf-form-wilayas"], opts);
export const cachedProducts = unstable_cache(
  (o: Parameters<typeof listPublicProducts>[0]) => listPublicProducts(o),
  ["sf-products"],
  opts,
);
export const cachedProductBySlug = unstable_cache((slug: string) => orNull(getProductBySlug(slug)), ["sf-product"], opts);
export const cachedCategoryBySlug = unstable_cache(
  async (slug: string) => {
    const c = await orNull(getCategoryBySlug(slug));
    return c && { id: c.id, name: c.name, slug: c.slug };
  },
  ["sf-category"],
  opts,
);
export const cachedLandingBySlug = unstable_cache((slug: string) => orNull(getLandingBySlug(slug)), ["sf-landing"], opts);
