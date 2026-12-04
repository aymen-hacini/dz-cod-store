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
 * Shrink big photos in the browser before upload (max 2000px, WebP) so they stay
 * fast on mobile and under the server's 4.5 MB request limit.
 */
async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif" || file.size < 600_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".webp", { type: "image/webp" });
  } catch {
    return file;
  }
}

/** Upload one file per request so several large photos never exceed the request size limit. */
export async function uploadFiles(files: FileList | File[]): Promise<string[]> {
  const urls: string[] = [];
  for (const f of Array.from(files)) {
    const fd = new FormData();
    fd.append("file", await shrink(f));
    const res = await api<{ items: { url: string }[] }>("/admin/uploads", { method: "POST", body: fd });
    urls.push(...res.items.map((i) => i.url));
  }
  return urls;
}
