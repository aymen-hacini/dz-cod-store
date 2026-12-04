import { z } from "zod";
import { adminRoute, body } from "@/server/http";
import { createApiToken, listApiTokens } from "@/server/services/admins";

export const GET = adminRoute(async ({ admin }) => ({ items: await listApiTokens(admin.id) }));
export const POST = adminRoute(
  async ({ req, admin }) => createApiToken(admin.id, (await body(req, z.object({ name: z.string().min(1).max(80) }))).name),
  { status: 201 },
);
