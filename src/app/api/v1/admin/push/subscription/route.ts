import { z } from "zod";
import { adminRoute, body } from "@/server/http";
import { subscribe, subscriptionInput, unsubscribe } from "@/server/services/push";

/** Save this device's push subscription (the JSON of PushSubscription). */
export const POST = adminRoute(async ({ req, admin }) => subscribe(admin.id, await body(req, subscriptionInput), req.headers.get("user-agent")), { status: 201 });

/** Stop notifications on this device. {"endpoint":"..."} */
export const DELETE = adminRoute(async ({ req }) => unsubscribe((await body(req, z.object({ endpoint: z.string().max(1000) }))).endpoint));
