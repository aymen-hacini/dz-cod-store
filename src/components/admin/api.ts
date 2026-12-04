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

export async function uploadFiles(files: FileList | File[]): Promise<string[]> {
  const fd = new FormData();
  Array.from(files).forEach((f) => fd.append("file", f));
  const res = await api<{ items: { url: string }[] }>("/admin/uploads", { method: "POST", body: fd });
  return res.items.map((i) => i.url);
}
