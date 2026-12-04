import { adminRoute, query } from "@/server/http";
import { getStats } from "@/server/services/stats";

export const GET = adminRoute(async ({ req }) => {
  const q = query(req);
  return getStats(q.get("from") ? new Date(q.get("from")!) : undefined, q.get("to") ? new Date(q.get("to")!) : undefined);
});
