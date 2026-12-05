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

const BUCKET = process.env.SUPABASE_STORAGE_BUCKET || "store-images";
let bucketReady = false;

/** Upload to Supabase Storage (set up by the Vercel ↔ Supabase integration). Creates a public bucket on first use. */
async function supabaseUpload(key: string, bytes: Buffer, type: string) {
  const base = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL)!.replace(/\/$/, "");
  const secret = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY)!;
  const auth = { Authorization: `Bearer ${secret}`, apikey: secret };
  if (!bucketReady) {
    const res = await fetch(`${base}/storage/v1/bucket`, {
      method: "POST",
      headers: { ...auth, "Content-Type": "application/json" },
      body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true, file_size_limit: MAX_BYTES, allowed_mime_types: Object.keys(TYPES) }),
    });
    // 400/409 = already exists
    if (!res.ok && res.status !== 400 && res.status !== 409) throw new Error(`Supabase Storage: ${res.status} ${await res.text()}`);
    bucketReady = true;
  }
  const res = await fetch(`${base}/storage/v1/object/${BUCKET}/${key}`, {
    method: "POST",
    headers: { ...auth, "Content-Type": type, "Cache-Control": "31536000", "x-upsert": "false" },
    body: new Uint8Array(bytes),
  });
  if (!res.ok) throw new Error(`Supabase Storage: ${res.status} ${await res.text()}`);
  return `${base}/storage/v1/object/public/${BUCKET}/${key}`;
}

/** Save an uploaded image: Supabase Storage, else S3-compatible storage, else public/uploads (local dev). */
export async function saveUpload(file: File): Promise<{ url: string }> {
  if (!TYPES[file.type]) throw badRequest("نوع الملف غير مدعوم (jpg, png, webp, gif, avif)");
  if (file.size > MAX_BYTES) throw badRequest("حجم الصورة أكبر من 8 ميغابايت");
  return saveImageBytes(Buffer.from(await file.arrayBuffer()), file.type);
}

/** Same storage as uploads, for images made on the server (AI generated). */
export async function saveImageBytes(bytes: Buffer, type: string): Promise<{ url: string }> {
  const ext = TYPES[type];
  if (!ext) throw badRequest("نوع الصورة غير مدعوم");
  if (bytes.length > MAX_BYTES) throw badRequest("حجم الصورة أكبر من 8 ميغابايت");
  const file = { type };
  const now = new Date();
  const key = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${randomBytes(8).toString("hex")}.${ext}`;

  if ((process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) && (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY)) {
    return { url: await supabaseUpload(key, bytes, file.type) };
  }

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
