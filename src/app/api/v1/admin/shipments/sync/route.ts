import { adminRoute } from "@/server/http";
import { syncShipments } from "@/server/services/orders";

export const maxDuration = 60;

/** Pull the latest statuses from the connected shipping companies now. */
export const POST = adminRoute(async () => syncShipments());
