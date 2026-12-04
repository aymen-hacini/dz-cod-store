import { adminRoute, query } from "@/server/http";
import { listAbandoned } from "@/server/services/orders";

export const GET = adminRoute(async ({ req }) => {
  const q = query(req);
  return listAbandoned({ page: Number(q.get("page") ?? 1), limit: Number(q.get("limit") ?? 50), includeContacted: q.get("includeContacted") === "true" });
});
