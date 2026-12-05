import { z } from "zod";
import { adminRoute, body } from "@/server/http";
import { signUpload } from "@/server/services/uploads";

/**
 * {"type":"image/jpeg","size":1234567} → {"uploadUrl","publicUrl"} for uploading the original
 * file straight to storage (PUT multipart to uploadUrl). {"uploadUrl":null} when direct upload
 * isn't available: use POST /admin/uploads instead.
 */
export const POST = adminRoute(async ({ req }) => {
  const { type, size } = await body(req, z.object({ type: z.string().max(50), size: z.number().int().min(1) }));
  return (await signUpload(type, size)) ?? { uploadUrl: null, publicUrl: null };
});
