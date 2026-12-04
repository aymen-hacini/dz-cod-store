import { z } from "zod";
import { adminRoute, body, intParam } from "@/server/http";
import { deleteAbandoned, markAbandonedContacted } from "@/server/services/orders";

type P = { id: string };
export const PATCH = adminRoute<P>(async ({ req, params }) => markAbandonedContacted(intParam(params.id), (await body(req, z.object({ contacted: z.boolean() }))).contacted));
export const DELETE = adminRoute<P>(async ({ params }) => deleteAbandoned(intParam(params.id)));
