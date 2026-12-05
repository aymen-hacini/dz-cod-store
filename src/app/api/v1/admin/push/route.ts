import { adminRoute } from "@/server/http";
import { deviceCount, publicKey } from "@/server/services/push";

/** VAPID public key for PushManager.subscribe, and how many devices this admin has subscribed. */
export const GET = adminRoute(async ({ admin }) => ({ ...(await publicKey()), ...(await deviceCount(admin.id)) }));
