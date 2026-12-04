import { adminRoute, body, query } from "@/server/http";
import { adminListProducts, createProduct, productInput } from "@/server/services/catalog";

export const GET = adminRoute(async ({ req }) => {
  const q = query(req);
  return adminListProducts({
    q: q.get("q") ?? undefined,
    categoryId: q.get("categoryId") ? Number(q.get("categoryId")) : undefined,
    lowStock: q.get("lowStock") === "true",
    page: Number(q.get("page") ?? 1),
    limit: Number(q.get("limit") ?? 50),
  });
});
export const POST = adminRoute(async ({ req }) => createProduct(await body(req, productInput)), { status: 201 });
