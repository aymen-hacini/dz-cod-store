/**
 * ECOTRACK public API (the platform DHD Express and several other Algerian carriers run on).
 * Docs: https://documenter.getpostman.com/view/14517169/Tz5je15g
 *
 *  - Auth: "Authorization: Bearer <api_token>" on every call.
 *  - Rate limit: 50 requests / minute per token.
 *  - Orders are created with query parameters, then "validated" (sent to pickup).
 */
import { ApiError } from "../errors";
import type { ParcelInput, TrackResult } from "./carriers";
import { normalizeStatus } from "./carriers";

export type EcotrackCfg = { token: string; domain?: string; autoValidate?: boolean };

const TIMEOUT = 20_000;
export const DEFAULT_DOMAIN = "dhd.ecotrack.dz";

/** Accepts "dhd.ecotrack.dz", "https://dhd.ecotrack.dz/", etc. */
export function ecotrackHost(domain?: string) {
  const d = (domain || DEFAULT_DOMAIN).trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase();
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d) ? d : DEFAULT_DOMAIN;
}
const base = (cfg: EcotrackCfg) => `https://${ecotrackHost(cfg.domain)}/api/v1`;

type Opts = { method?: "GET" | "POST" | "DELETE"; query?: Record<string, string | string[] | undefined>; json?: unknown; auth?: boolean; raw?: boolean };

function buildQuery(q: Opts["query"]) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(q ?? {})) {
    if (v === undefined || v === "") continue;
    if (Array.isArray(v)) v.forEach((x) => sp.append(k, x));
    else sp.set(k, v);
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

/** Turn ECOTRACK's error bodies ({message}, {errors:{field:[msg]}}) into one readable line. */
function errorText(data: unknown, fallback: string) {
  if (data && typeof data === "object") {
    const d = data as { message?: unknown; errors?: unknown; error?: unknown };
    const parts: string[] = [];
    if (d.errors && typeof d.errors === "object") {
      for (const [field, msgs] of Object.entries(d.errors as Record<string, unknown>)) {
        parts.push(`${field}: ${Array.isArray(msgs) ? msgs.join("، ") : String(msgs)}`);
      }
    }
    if (!parts.length && d.message) parts.push(String(d.message));
    if (!parts.length && d.error) parts.push(String(d.error));
    if (parts.length) return parts.join(" | ");
  }
  return typeof data === "string" && data.trim() ? data.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 200) : fallback;
}

export async function ecoFetch(cfg: EcotrackCfg, path: string, opts: Opts = {}): Promise<unknown> {
  const url = `${base(cfg)}/${path}${buildQuery(opts.query)}`;
  const headers: Record<string, string> = { Accept: opts.raw ? "application/pdf,*/*" : "application/json" };
  if (opts.auth !== false) headers.Authorization = `Bearer ${cfg.token.trim()}`;
  if (opts.json !== undefined) headers["Content-Type"] = "application/json";

  let res: Response | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      res = await fetch(url, {
        method: opts.method ?? "GET",
        headers,
        body: opts.json !== undefined ? JSON.stringify(opts.json) : undefined,
        signal: AbortSignal.timeout(TIMEOUT),
        cache: "no-store",
      });
    } catch (e) {
      throw new ApiError(502, "carrier_unreachable", `ECOTRACK: تعذر الاتصال بـ ${ecotrackHost(cfg.domain)} (${(e as Error).message})`);
    }
    // 50 requests/minute: wait once and retry.
    if (res.status === 429 && attempt === 0) {
      const wait = Math.min(Number(res.headers.get("retry-after")) || 3, 10);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    break;
  }
  res = res!;
  if (opts.raw && res.ok) return res;

  const text = await res.text();
  let data: unknown = text;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON */
  }
  if (res.status === 401) throw new ApiError(400, "carrier_auth", "ECOTRACK: التوكن غير صحيح أو منتهي. انسخه من جديد من حسابك.");
  if (res.status === 403) throw new ApiError(400, "carrier_auth", `ECOTRACK: هذا التوكن غير مسموح له باستعمال API (${errorText(data, "403")}). فعّل الوصول إلى API من حسابك أو اطلبه من الشركة.`);
  if (res.status === 429) throw new ApiError(429, "carrier_rate_limited", "ECOTRACK: تجاوزت حد 50 طلب في الدقيقة، أعد المحاولة بعد قليل.");
  if (res.status === 404 && typeof data === "string") throw new ApiError(502, "carrier_error", `ECOTRACK: الرابط غير موجود، تحقق من عنوان المنصة (${ecotrackHost(cfg.domain)})`);
  if (!res.ok) throw new ApiError(res.status === 422 ? 400 : 502, "carrier_error", `ECOTRACK: ${errorText(data, String(res.status))}`);
  return data;
}

// ---------------------------------------------------------------- token check
/**
 * GET /validate/token?api_token=... answers whether the token exists and whether
 * public API access is enabled for it. Then one authenticated call confirms Bearer auth works.
 */
export async function validateToken(cfg: EcotrackCfg) {
  if (!cfg.token.trim()) throw new ApiError(400, "carrier_auth", "أدخل التوكن أولا");
  const res = await ecoFetch(cfg, "validate/token", { query: { api_token: cfg.token.trim() }, auth: false });
  const txt = JSON.stringify(res ?? "").toLowerCase();
  if (/not allowed|non autoris|not_allowed/.test(txt)) {
    throw new ApiError(400, "carrier_auth", "ECOTRACK: التوكن صحيح لكن الوصول إلى API غير مفعل في حسابك. اطلب من DHD تفعيل API (Accès API publique).");
  }
  if (/invalid|invalide|incorrect|false/.test(txt) && !/"success":true|"valid":true/.test(txt)) {
    throw new ApiError(400, "carrier_auth", "ECOTRACK: التوكن غير صحيح. انسخه كاملا من صفحة API في حسابك بدون فراغات.");
  }
  // Confirm Bearer auth on a cheap read.
  await ecoFetch(cfg, "get/wilayas");
  return { ok: true, domain: ecotrackHost(cfg.domain) };
}

// ---------------------------------------------------------------- communes
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

type EcoCommune = { name: string; desk: boolean | null };
const communeCache = new Map<string, { at: number; rows: EcoCommune[] }>();

const truthy = (v: unknown) => v === true || v === 1 || v === "1" || (typeof v === "string" && /^(true|oui|yes)$/i.test(v));

/**
 * GET /get/communes?wilaya_id=N. Each row carries the commune name ("nom") and whether
 * the carrier has a stop desk there ("has_stop_desk"). desk is null when the field is missing.
 * Cached 6 hours per platform and wilaya (the API allows 50 calls/minute).
 */
export async function ecoCommunes(cfg: EcotrackCfg, wilaya: number): Promise<EcoCommune[]> {
  const key = `${ecotrackHost(cfg.domain)}:${wilaya}`;
  const hit = communeCache.get(key);
  if (hit && Date.now() - hit.at < 6 * 3600_000) return hit.rows;
  const data = await ecoFetch(cfg, "get/communes", { query: { wilaya_id: String(wilaya) } });
  const list = Array.isArray(data) ? data : data && typeof data === "object" ? Object.values(data as object) : [];
  const rows: EcoCommune[] = [];
  for (const r of list) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const name = String(o.nom ?? o.name ?? o.commune ?? "").trim();
    if (!name) continue;
    const flag = o.has_stop_desk ?? o.stop_desk ?? o.hasStopDesk ?? o.is_stop_desk;
    rows.push({ name, desk: flag === undefined || flag === null ? null : truthy(flag) });
  }
  if (rows.length) communeCache.set(key, { at: Date.now(), rows });
  return rows;
}

const stripCore = (s: string) => s.replace(/\b(el|al|ain|oued|sidi|bordj|ouled|beni|bir|hassi|ben|bou)\b/g, "").replace(/\s+/g, "");

/** Find the carrier's spelling of a commune name (exact, then looser matches). */
export function pickName(names: string[], name: string): string | undefined {
  const target = fold(name);
  if (!target) return undefined;
  return (
    names.find((n) => fold(n) === target) ??
    names.find((n) => fold(n).replace(/\s+/g, "") === target.replace(/\s+/g, "")) ??
    names.find((n) => stripCore(fold(n)) && stripCore(fold(n)) === stripCore(target)) ??
    names.find((n) => fold(n).length > 3 && (fold(n).includes(target) || target.includes(fold(n))))
  );
}

/**
 * ECOTRACK rejects a commune name it doesn't know, so map ours to theirs
 * (e.g. "Bordj El Kiffan" vs "Bordj el kiffan", "El Harrach" vs "Harrach").
 */
async function matchCommune(cfg: EcotrackCfg, wilaya: number, name: string) {
  let rows: EcoCommune[];
  try {
    rows = await ecoCommunes(cfg, wilaya);
  } catch {
    return name;
  }
  return pickName(rows.map((r) => r.name), name) ?? name;
}

/**
 * Which of our communes have a stop desk on this platform.
 * Returns null when the platform doesn't say (no flag in its data), so callers show every commune.
 */
export async function stopDeskFlags(cfg: EcotrackCfg, wilaya: number, ours: { id: number; nameFr: string }[]) {
  const rows = await ecoCommunes(cfg, wilaya);
  if (!rows.length || rows.every((r) => r.desk === null)) return null;
  const names = rows.map((r) => r.name);
  const desk = new Map(rows.map((r) => [r.name, !!r.desk]));
  const out = new Map<number, boolean>();
  for (const c of ours) {
    const n = pickName(names, c.nameFr);
    out.set(c.id, n ? desk.get(n) === true : false);
  }
  return out;
}

/** ECOTRACK wants 9-10 digits: 0555123456 or 555123456. */
export function ecoPhone(phone: string) {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("213")) d = `0${d.slice(3)}`;
  if (d.length === 9) d = `0${d}`;
  return d;
}

// ---------------------------------------------------------------- orders
export async function createOrder(cfg: EcotrackCfg, p: ParcelInput) {
  const commune = await matchCommune(cfg, p.wilayaCode, p.communeNameFr);
  const res = (await ecoFetch(cfg, "create/order", {
    method: "POST",
    query: {
      reference: `CMD-${p.orderId}`,
      nom_client: p.customerName.slice(0, 255),
      telephone: ecoPhone(p.phone),
      adresse: (p.address?.trim() || commune).slice(0, 255),
      code_wilaya: String(p.wilayaCode),
      commune,
      montant: String(p.total), // amount collected from the customer, delivery included
      remarque: p.note?.slice(0, 255) || undefined,
      produit: p.products.slice(0, 255),
      quantite: String(p.quantity),
      type: "1", // 1 = delivery
      stop_desk: p.deliveryType === "desk" ? "1" : "0",
    },
  })) as { success?: boolean; tracking?: string; message?: string };
  if (!res || typeof res !== "object" || !res.tracking) {
    throw new ApiError(502, "carrier_error", `ECOTRACK: ${errorText(res, "لم يتم إنشاء الطرد")}`);
  }
  if (cfg.autoValidate) await shipOrder(cfg, res.tracking).catch(() => null);
  return res.tracking;
}

/** Validate the parcel and ask for pickup (otherwise it waits in the ECOTRACK dashboard). */
export async function shipOrder(cfg: EcotrackCfg, tracking: string) {
  return ecoFetch(cfg, "valid/order", { method: "POST", query: { tracking, ask_collection: "1" } });
}

/** Delete a parcel that has not been validated (picked up) yet. */
export async function deleteOrder(cfg: EcotrackCfg, tracking: string) {
  return ecoFetch(cfg, "delete/order", { method: "DELETE", query: { tracking } });
}

/** Ask the carrier to return a parcel to the store. */
export async function askReturn(cfg: EcotrackCfg, tracking: string) {
  return ecoFetch(cfg, "ask/for/order/return", { method: "POST", query: { tracking } });
}

/** Confirm that returned parcels were received back. */
export async function validateReturns(cfg: EcotrackCfg, trackings: string[]) {
  return ecoFetch(cfg, "valid/returns", { method: "POST", json: { trackings } });
}

/** Shipping label PDF. */
export async function label(cfg: EcotrackCfg, tracking: string) {
  return (await ecoFetch(cfg, "get/order/label", { query: { tracking }, raw: true })) as Response;
}

/** Status history of one parcel, newest first. */
export async function history(cfg: EcotrackCfg, tracking: string) {
  const data = await ecoFetch(cfg, "get/tracking/info", { query: { tracking } });
  const row = keyedRows(data)[0]?.[1] ?? (data as Record<string, unknown>);
  return activities(row)
    .map((a) => ({ status: String(a.status ?? a.content ?? ""), date: `${a.date ?? ""} ${a.time ?? ""}`.trim(), place: a.station ?? a.wilaya ?? null }))
    .filter((a) => a.status)
    .reverse();
}

/** ECOTRACK dates come as "2026-12-30" or as "30/12/2026" / "30-12-2026", with an optional time. 0 = unreadable. */
function stamp(m: Record<string, unknown>) {
  let d = String(m.date ?? "").trim();
  const time = String(m.time ?? "").trim();
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(.*)$/.exec(d);
  if (dmy) d = `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}${dmy[4]}`;
  d = d.replace(/\//g, "-");
  return Date.parse(time && !/[T ]\d/.test(d) ? `${d} ${time}` : d) || 0;
}

/** Every parcel's history starts with this event, which tells us the list's order when dates can't be read. */
const CREATED = "order_information_received_by_carrier";
const NOTE = "notification_on_order"; // a remark on the parcel, not a status
const statusKey = (a: Record<string, unknown>) => String(a.status ?? "").trim().toLowerCase();

/** A parcel's events, oldest first. */
function activities(row: Record<string, unknown> | undefined) {
  if (!row) return [];
  const acts = Array.isArray(row.activity) ? (row.activity as Record<string, unknown>[]) : [];
  if (acts.length < 2) return acts;
  const rows = acts.map((a, i) => ({ a, i, at: stamp(a) }));
  if (rows.every((r) => r.at)) return rows.sort((x, y) => x.at - y.at || x.i - y.i).map((r) => r.a);
  // Unreadable dates: keep the carrier's order, flipped if it lists the newest event first.
  return statusKey(acts[acts.length - 1]) === CREATED && statusKey(acts[0]) !== CREATED ? [...acts].reverse() : acts;
}

function keyedRows(data: unknown): [string, Record<string, unknown>][] {
  const d = data && typeof data === "object" && "data" in data ? (data as { data: unknown }).data : data;
  if (Array.isArray(d)) return d.filter((r) => r && typeof r === "object" && "tracking" in r).map((r) => [String(r.tracking), r]);
  if (d && typeof d === "object") {
    return Object.entries(d as Record<string, unknown>)
      .filter(([, v]) => v && typeof v === "object")
      .map(([k, v]) => [String((v as { tracking?: unknown }).tracking ?? k), v as Record<string, unknown>]);
  }
  return [];
}

/** Latest status of up to N parcels (100 per request). */
export async function track(cfg: EcotrackCfg, trackings: string[]): Promise<TrackResult[]> {
  const out: TrackResult[] = [];
  for (let i = 0; i < trackings.length; i += 100) {
    const data = await ecoFetch(cfg, "get/trackings/info", { query: { "trackings[]": trackings.slice(i, i + 100) } });
    for (const [tracking, row] of keyedRows(data)) {
      const acts = activities(row);
      const latest = acts.filter((a) => statusKey(a) !== NOTE).pop() ?? acts[acts.length - 1];
      const raw = String(latest?.status ?? row.status ?? row.last_status ?? "");
      if (raw) out.push({ tracking, raw, state: normalizeStatus(raw) });
    }
  }
  return out;
}
