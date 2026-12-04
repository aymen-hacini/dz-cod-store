import { route, query } from "@/server/http";
import { listPublicProducts } from "@/server/services/catalog";

export const GET = route(async ({ req }) => {
  const q = query(req);
  return listPublicProducts({
    categorySlug: q.get("category") ?? undefined,
    featured: q.get("featured") === "true",
    q: q.get("q") ?? undefined,
    page: Number(q.get("page") ?? 1),
    limit: Number(q.get("limit") ?? 24),
  });
});
