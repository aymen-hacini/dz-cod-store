import { adminRoute, query } from "@/server/http";
import { exportOrdersCsv, orderListQuery } from "@/server/services/orders";

/** CSV export (Excel friendly). Same filters as the list, plus ids=1,2,3. */
export const GET = adminRoute(async ({ req }) => {
  const params = Object.fromEntries(query(req));
  const ids = params.ids ? params.ids.split(",").map(Number).filter(Boolean) : undefined;
  delete params.ids;
  const csv = await exportOrdersCsv(orderListQuery.parse(params), ids);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="orders-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
});
