import { z } from "zod";
import { adminRoute, body } from "@/server/http";
import { changePassword } from "@/server/services/admins";

export const POST = adminRoute(async ({ req, admin }) => {
  const i = await body(req, z.object({ currentPassword: z.string(), newPassword: z.string().min(8) }));
  return changePassword(admin.id, i.currentPassword, i.newPassword);
});
