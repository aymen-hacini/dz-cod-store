import { randomBytes } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { badRequest } from "../errors";

const MAX_BYTES = 8 * 1024 * 1024;
const TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

/** Save an uploaded image to S3-compatible storage if configured, else to public/uploads. */
export async function saveUpload(file: File): Promise<{ url: string }> {
  const ext = TYPES[file.type];
  if (!ext) throw badRequest("نوع الملف غير مدعوم (jpg, png, webp, gif, avif)");
  if (file.size > MAX_BYTES) throw badRequest("حجم الصورة أكبر من 8 ميغابايت");
  const now = new Date();
  const key = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${randomBytes(8).toString("hex")}.${ext}`;
  const bytes = Buffer.from(await file.arrayBuffer());

  if (process.env.S3_BUCKET && process.env.S3_ENDPOINT) {
    const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3");
    const s3 = new S3Client({
      region: process.env.S3_REGION || "auto",
      endpoint: process.env.S3_ENDPOINT,
      credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID!, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY! },
      forcePathStyle: true,
    });
    await s3.send(
      new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Body: bytes, ContentType: file.type, CacheControl: "public, max-age=31536000, immutable" }),
    );
    return { url: `${process.env.S3_PUBLIC_URL!.replace(/\/$/, "")}/${key}` };
  }

  const dest = path.join(process.cwd(), "public", "uploads", key);
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, bytes);
  return { url: `/uploads/${key}` };
}
