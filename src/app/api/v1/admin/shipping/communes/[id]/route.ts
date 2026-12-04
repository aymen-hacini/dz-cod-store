import { z } from "zod";
import { adminRoute, body, intParam } from "@/server/http";
import { updateCommune } from "@/server/services/locations";

/** homePrice: null means "use the wilaya price". */
export const PATCH = adminRoute<{ id: string }>(async ({ req, params }) =>
  updateCommune(intParam(params.id), await body(req, z.object({ homePrice: z.number().int().min(0).nullable().optional(), active: z.boolean().optional() }))),
);
