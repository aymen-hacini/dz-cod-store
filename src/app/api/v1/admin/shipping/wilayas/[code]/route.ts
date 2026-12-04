import { z } from "zod";
import { adminRoute, body, intParam } from "@/server/http";
import { listCommunes, updateWilaya } from "@/server/services/locations";

type P = { code: string };
export const GET = adminRoute<P>(async ({ params }) => ({ items: await listCommunes(intParam(params.code, "code"), true) }));
export const PATCH = adminRoute<P>(async ({ req, params }) =>
  updateWilaya(
    intParam(params.code, "code"),
    await body(req, z.object({ homePrice: z.number().int().min(0).optional(), deskPrice: z.number().int().min(0).optional(), deskAvailable: z.boolean().optional(), active: z.boolean().optional() })),
  ),
);
