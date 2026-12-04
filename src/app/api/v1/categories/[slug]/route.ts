import { route, query } from "@/server/http";
import { getCategoryBySlug, listPublicProducts } from "@/server/services/catalog";

export const GET = route<{ slug: string }>(async ({ req, params }) => {
  const category = await getCategoryBySlug(params.slug);
  const q = query(req);
  const products = await listPublicProducts({ categorySlug: params.slug, page: Number(q.get("page") ?? 1), limit: Number(q.get("limit") ?? 24) });
  return { category, products };
});
