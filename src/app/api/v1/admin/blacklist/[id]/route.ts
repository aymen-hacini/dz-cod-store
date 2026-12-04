import { adminRoute, intParam } from "@/server/http";
import { removeFromBlacklist } from "@/server/services/fraud";

/** Unblock. */
export const DELETE = adminRoute<{ id: string }>(async ({ params }) => removeFromBlacklist(intParam(params.id)));
