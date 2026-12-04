import { adminRoute, body } from "@/server/http";
import { bulkAction, bulkInput } from "@/server/services/orders";

/** {"action":"status","ids":[1,2],"status":"confirmed"} | {"action":"ship","ids":[..],"carrier":"yalidine"} | {"action":"delete","ids":[..]} */
export const POST = adminRoute(async ({ req, admin }) => bulkAction(await body(req, bulkInput), admin.id));
