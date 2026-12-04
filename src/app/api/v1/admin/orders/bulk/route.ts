import { adminRoute, body } from "@/server/http";
import { after } from "next/server";
import { bulkAction, bulkInput } from "@/server/services/orders";
import { onOrderChanged } from "@/server/services/notify";
import { onMarkedSpam } from "@/server/services/fraud";

/** {"action":"status","ids":[1,2],"status":"confirmed"} | {"action":"ship","ids":[..],"carrier":"yalidine"} | {"action":"delete","ids":[..]} */
export const POST = adminRoute(async ({ req, admin }) => {
  const input = await body(req, bulkInput);
  const res = await bulkAction(input, admin.id);
  const okIds = res.results.filter((r) => r.ok).map((r) => r.id);
  if (input.action !== "delete") after(() => onOrderChanged(okIds));
  if (input.action === "status" && input.status === "spam") after(() => onMarkedSpam(okIds));
  return res;
});
