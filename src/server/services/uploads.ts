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

/** Direct-to-storage uploads (browser → Supabase) can be this big: full-resolution landing images. */
const DIRECT_MAX = 25 * 1024 * 1024;

function supa() {
  const base = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL)?.replace(/\/$/, "");
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!base || !secret) return null;
  return { base, auth: { Authorization: `Bearer ${secret}`, apikey: secret } };
}

/** Create the public bucket on first use, and make sure it accepts large images. */
async function ensureBucket(base: string, auth: Record<string, string>) {
  if (bucketReady) return;
  const cfg = { public: true, file_size_limit: DIRECT_MAX, allowed_mime_types: Object.keys(TYPES) };
  const res = await fetch(`${base}/storage/v1/bucket`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({ id: BUCKET, name: BUCKET, ...cfg }),
  });
  if (!res.ok && res.status !== 400 && res.status !== 409) throw new Error(`Supabase Storage: ${res.status} ${await res.text()}`);
  if (!res.ok) {
    // already exists: raise its size limit (older buckets were created with 8 MB)
    await fetch(`${base}/storage/v1/bucket/${BUCKET}`, { method: "PUT", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify(cfg) }).catch(() => {});
  }
  bucketReady = true;
}

const newKey = (ext: string) => {
  const now = new Date();
  return `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${randomBytes(8).toString("hex")}.${ext}`;
};

/**
 * A one-time signed URL so the browser uploads the original file straight to Supabase Storage,
 * untouched (no resizing, no recompression, no 4.5 MB Vercel request limit).
 * Returns null when Supabase Storage isn't configured; the caller then falls back to /admin/uploads.
 */
export async function signUpload(type: string, size: number) {
  const s = supa();
  if (!s) return null;
  const ext = TYPES[type];
  if (!ext) throw badRequest("نوع الملف غير مدعوم (jpg, png, webp, gif, avif)");
  if (size > DIRECT_MAX) throw badRequest("حجم الصورة أكبر من 25 ميغابايت");
  await ensureBucket(s.base, s.auth);
  const key = newKey(ext);
  const res = await fetch(`${s.base}/storage/v1/object/upload/sign/${BUCKET}/${key}`, { method: "POST", headers: { ...s.auth, "Content-Type": "application/json" }, body: "{}" });
  if (!res.ok) throw new Error(`Supabase Storage: ${res.status} ${await res.text()}`);
  const { url } = (await res.json()) as { url: string };
  return { uploadUrl: `${s.base}/storage/v1${url}`, publicUrl: `${s.base}/storage/v1/object/public/${BUCKET}/${key}` };
}

/** Upload to Supabase Storage (set up by the Vercel ↔ Supabase integration). Creates a public bucket on first use. */
async function supabaseUpload(key: string, bytes: Buffer, type: string) {
  const { base, auth } = supa()!;
  await ensureBucket(base, auth);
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
