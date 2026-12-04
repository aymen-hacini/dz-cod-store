import { adminRoute, query } from "@/server/http";
import { orderListQuery, statusCounts } from "@/server/services/orders";

/** Order count per status (for the status tabs), with the same filters as the list. */
export const GET = adminRoute(async ({ req }) => statusCounts(orderListQuery.partial().parse(Object.fromEntries(query(req)))));
