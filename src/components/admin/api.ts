"use client";

export class ApiClientError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

/** Calls the store's own REST API with the admin session cookie. */
export async function api<T = unknown>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const res = await fetch(`/api/v1${path}`, {
    ...rest,
    headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
    credentials: "same-origin",
  });
  if (res.status === 401 && typeof window !== "undefined" && !path.startsWith("/auth/login")) {
    window.location.href = `/admin/login?next=${encodeURIComponent(window.location.pathname)}`;
  }
  const ct = res.headers.get("content-type") ?? "";
  const data = ct.includes("application/json") ? await res.json() : await res.text();
  if (!res.ok) {
    const e = (data as { error?: { code: string; message: string; details?: { path: string; message: string }[] } })?.error;
    const detail = e?.details?.[0];
    throw new ApiClientError(res.status, e?.code ?? "error", detail ? `${detail.path}: ${detail.message}` : (e?.message ?? "خطأ"), e?.details);
  }
  return data as T;
}

/**
 * Fallback only (no direct storage upload): the server route is limited to 4.5 MB per request,
 * so a file bigger than that is re-encoded at high quality, keeping up to 4096 px on the long side.
 */
async function fitForServer(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif" || file.size <= 4_300_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 4096 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    const g = canvas.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    for (const q of [0.95, 0.9, 0.85]) {
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", q));
      if (blob && blob.size <= 4_300_000) return new File([blob], file.name.replace(/\.\w+$/, "") + ".webp", { type: "image/webp" });
    }
    return file;
  } catch {
    return file;
  }
}

const OK_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];

/** iPhone HEIC photos aren't shown by browsers: convert to a full-size, high-quality JPEG. */
async function toWebSafe(file: File): Promise<File> {
  if (OK_TYPES.includes(file.type)) return file;
  const bmp = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.95));
  if (!blob) throw new ApiClientError(400, "bad_image", "تعذر قراءة الصورة، استعمل JPG أو PNG");
  return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}

/** Upload the original file straight to storage (full resolution, no recompression). Null if unavailable. */
async function directUpload(f: File): Promise<string | null> {
  const sign = await api<{ uploadUrl: string | null; publicUrl: string | null }>("/admin/uploads/sign", { method: "POST", json: { type: f.type, size: f.size } });
  if (!sign.uploadUrl || !sign.publicUrl) return null;
  const fd = new FormData();
  fd.append("cacheControl", "31536000");
  fd.append("", f);
  const res = await fetch(sign.uploadUrl, { method: "PUT", body: fd, headers: { "x-upsert": "false" } });
  if (!res.ok) throw new ApiClientError(res.status, "upload_failed", `فشل رفع الصورة (${res.status})`);
  return sign.publicUrl;
}

/** Upload one file per request so several large photos never exceed the request size limit. */
export async function uploadFiles(files: FileList | File[]): Promise<string[]> {
  const urls: string[] = [];
  for (let f of Array.from(files)) {
    f = await toWebSafe(f);
    const direct = await directUpload(f);
    if (direct) {
      urls.push(direct);
      continue;
    }
    const fd = new FormData();
    fd.append("file", await fitForServer(f));
    const res = await api<{ items: { url: string }[] }>("/admin/uploads", { method: "POST", body: fd });
    urls.push(...res.items.map((i) => i.url));
  }
  return urls;
}
