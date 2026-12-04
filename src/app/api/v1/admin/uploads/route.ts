import { adminRoute } from "@/server/http";
import { badRequest } from "@/server/errors";
import { saveUpload } from "@/server/services/uploads";

/** multipart/form-data with one or more "file" fields. Returns {"items":[{"url":...}]} */
export const POST = adminRoute(async ({ req }) => {
  const form = await req.formData().catch(() => null);
  const files = (form?.getAll("file") ?? []).filter((f): f is File => f instanceof File);
  if (!files.length) throw badRequest("لم يتم إرسال أي ملف");
  return { items: await Promise.all(files.map(saveUpload)) };
}, { status: 201 });
