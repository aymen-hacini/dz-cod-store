import { adminRoute, intParam } from "@/server/http";
import { convertAbandoned } from "@/server/services/orders";

/** Turn an abandoned cart into a pending order. */
export const POST = adminRoute<{ id: string }>(async ({ params, admin }) => convertAbandoned(intParam(params.id), admin.id), { status: 201 });
