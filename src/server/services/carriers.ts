/**
 * Shipping company integrations: create parcels and read tracking statuses.
 *
 *  - DHD Express: ECOTRACK platform (https://dhd.ecotrack.dz), Bearer API token.
 *  - ZR Express: Procolis API (https://procolis.com/api_v1), "token" + "key" headers.
 *  - Yalidine: https://api.yalidine.app/v1, X-API-ID + X-API-TOKEN headers.
 */
import { ApiError } from "../errors";
import type { Integrations } from "./integrations";
import * as eco from "./ecotrack";

export type CarrierId = "dhd" | "zr_express" | "yalidine";
export const INTEGRATED: CarrierId[] = ["dhd", "zr_express", "yalidine"];

export type ParcelInput = {
  orderId: number;
  customerName: string;
  phone: string;
  wilayaCode: number;
  wilayaNameFr: string;
  communeNameFr: string;
  address: string | null;
  deliveryType: "home" | "desk";
  total: number;
  freeShipping?: boolean;
  products: string;
  quantity: number;
  note?: string | null;
};

/** Normalized tracking state. */
export type Tracked = "in_transit" | "delivered" | "returned" | "failed" | "pending";
export type TrackResult = { tracking: string; raw: string; state: Tracked };

const TIMEOUT = 20_000;

async function http(url: string, init: RequestInit & { label: string }) {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT), cache: "no-store" });
  } catch (e) {
    throw new ApiError(502, "carrier_unreachable", `${init.label}: تعذر الاتصال (${(e as Error).message})`);
  }
  const text = await res.text();
  let data: unknown = text;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* keep text */
  }
  if (res.status === 401 || res.status === 403) throw new ApiError(400, "carrier_auth", `${init.label}: مفاتيح API غير صحيحة`);
  if (!res.ok) {
    const msg = typeof data === "object" && data && "message" in data ? String((data as { message: unknown }).message) : text.slice(0, 200);
    throw new ApiError(502, "carrier_error", `${init.label}: ${msg || res.status}`);
  }
  return data;
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Map a carrier's raw status wording to our order states. */
export function normalizeStatus(raw: string): Tracked {
  const s = fold(raw);
  if (!s) return "pending";
  if (/retour|return|echec|failed|echange echoue/.test(s)) return "returned";
  if (/annul|cancel/.test(s)) return "failed";
  if (/en livraison|sorti|out for/.test(s)) return "in_transit";
  if (/livre|delivered|encaiss|paye|payed|paid/.test(s)) return "delivered";
  if (/en preparation|pas encore|a verifier|order information received|notification on order|pret a expedi|prete a expedier|en ramassage/.test(s)) return "pending";
  return "in_transit";
}

const splitName = (full: string) => {
  const parts = full.trim().split(/\s+/);
  return { first: parts[0] || full, last: parts.slice(1).join(" ") || parts[0] || full };
};

// ---------------------------------------------------------------- ECOTRACK (DHD): see ecotrack.ts

// ---------------------------------------------------------------- ZR EXPRESS (Procolis)
const ZR_BASE = "https://procolis.com/api_v1";

async function zrCreate(cfg: Integrations["carriers"]["zr_express"], p: ParcelInput) {
  const tracking = `ST${p.orderId}${Date.now().toString(36).slice(-4).toUpperCase()}`;
  const res = (await http(`${ZR_BASE}/add_colis`, {
    method: "POST",
    headers: { token: cfg.token, key: cfg.key, "Content-Type": "application/json" },
    label: "ZR Express",
    body: JSON.stringify({
      Colis: [
        {
          Tracking: tracking,
          TypeLivraison: p.deliveryType === "desk" ? "1" : "0",
          TypeColis: "0",
          Confrimee: "1",
          Client: p.customerName,
          MobileA: p.phone,
          MobileB: "",
          Adresse: p.address || p.communeNameFr,
          IDWilaya: String(p.wilayaCode),
          Commune: p.communeNameFr,
          Total: String(p.total),
          Note: p.note ?? "",
          TProduit: p.products,
          id_Externe: String(p.orderId),
          Source: "",
        },
      ],
    }),
  })) as { Colis?: { MessageRetour?: string; Tracking?: string }[] };
  const c = res?.Colis?.[0];
  if (!c || c.MessageRetour !== "Good") throw new ApiError(502, "carrier_error", `ZR Express: ${c?.MessageRetour ?? "فشل إنشاء الطرد"}`);
  return c.Tracking || tracking;
}

async function zrTrack(cfg: Integrations["carriers"]["zr_express"], trackings: string[]): Promise<TrackResult[]> {
  const out: TrackResult[] = [];
  for (let i = 0; i < trackings.length; i += 50) {
    const res = (await http(`${ZR_BASE}/lire`, {
      method: "POST",
      headers: { token: cfg.token, key: cfg.key, "Content-Type": "application/json" },
      label: "ZR Express",
      body: JSON.stringify({ Colis: trackings.slice(i, i + 50).map((Tracking) => ({ Tracking })) }),
    })) as { Colis?: Record<string, unknown>[] } | null;
    for (const c of res?.Colis ?? []) {
      const raw = String(c.Situation ?? c.Statut ?? c.Status ?? "");
      if (c.Tracking && raw) out.push({ tracking: String(c.Tracking), raw, state: normalizeStatus(raw) });
    }
  }
  return out;
}

// ---------------------------------------------------------------- YALIDINE
const YAL_BASE = "https://api.yalidine.app/v1";
const yalHeaders = (cfg: Integrations["carriers"]["yalidine"]) => ({ "X-API-ID": cfg.apiId, "X-API-TOKEN": cfg.apiToken, "Content-Type": "application/json" });

async function yalidineCreate(cfg: Integrations["carriers"]["yalidine"], p: ParcelInput, fromWilayaNameFr: string) {
  let stopdeskId: number | undefined;
  if (p.deliveryType === "desk") {
    const centers = (await http(`${YAL_BASE}/centers/?wilaya_id=${p.wilayaCode}`, { headers: yalHeaders(cfg), label: "Yalidine" })) as {
      data?: { center_id: number; commune_name: string }[];
    };
    const list = centers?.data ?? [];
    const sameCommune = list.find((c) => fold(c.commune_name) === fold(p.communeNameFr));
    stopdeskId = (sameCommune ?? list[0])?.center_id;
    if (!stopdeskId) throw new ApiError(400, "carrier_error", "Yalidine: لا يوجد مكتب توصيل في هذه الولاية");
  }
  const { first, last } = splitName(p.customerName);
  const res = (await http(`${YAL_BASE}/parcels/`, {
    method: "POST",
    headers: yalHeaders(cfg),
    label: "Yalidine",
    body: JSON.stringify([
      {
        order_id: String(p.orderId),
        from_wilaya_name: fromWilayaNameFr,
        firstname: first,
        familyname: last,
        contact_phone: p.phone,
        address: p.address || p.communeNameFr,
        to_commune_name: p.communeNameFr,
        to_wilaya_name: p.wilayaNameFr,
        product_list: p.products,
        price: p.total,
        do_insurance: false,
        declared_value: p.total,
        length: 0,
        width: 0,
        height: 0,
        weight: 0,
        freeshipping: !!p.freeShipping,
        is_stopdesk: p.deliveryType === "desk",
        ...(stopdeskId ? { stopdesk_id: stopdeskId } : {}),
        has_exchange: false,
      },
    ]),
  })) as Record<string, { success?: boolean | string; tracking?: string; message?: string }>;
  const r = res?.[String(p.orderId)];
  if (!r || String(r.success) !== "true" || !r.tracking) throw new ApiError(502, "carrier_error", `Yalidine: ${r?.message ?? "فشل إنشاء الطرد"}`);
  return r.tracking;
}

async function yalidineTrack(cfg: Integrations["carriers"]["yalidine"], trackings: string[]): Promise<TrackResult[]> {
  const out: TrackResult[] = [];
  for (let i = 0; i < trackings.length; i += 50) {
    const res = (await http(`${YAL_BASE}/parcels/?tracking=${encodeURIComponent(trackings.slice(i, i + 50).join(","))}&page_size=50`, {
      headers: yalHeaders(cfg),
      label: "Yalidine",
    })) as { data?: { tracking: string; last_status: string }[] };
    for (const p of res?.data ?? []) if (p.last_status) out.push({ tracking: p.tracking, raw: p.last_status, state: normalizeStatus(p.last_status) });
  }
  return out;
}

// ---------------------------------------------------------------- public API
export function isEnabled(cfg: Integrations, carrier: string): carrier is CarrierId {
  if (carrier === "dhd") return cfg.carriers.dhd.enabled && !!cfg.carriers.dhd.token;
  if (carrier === "zr_express") return cfg.carriers.zr_express.enabled && !!cfg.carriers.zr_express.token && !!cfg.carriers.zr_express.key;
  if (carrier === "yalidine") return cfg.carriers.yalidine.enabled && !!cfg.carriers.yalidine.apiId && !!cfg.carriers.yalidine.apiToken;
  return false;
}

export async function createParcel(cfg: Integrations, carrier: CarrierId, p: ParcelInput, fromWilayaNameFr: string): Promise<string> {
  if (carrier === "dhd") return eco.createOrder(cfg.carriers.dhd, p);
  if (carrier === "zr_express") return zrCreate(cfg.carriers.zr_express, p);
  return yalidineCreate(cfg.carriers.yalidine, p, fromWilayaNameFr);
}

export async function trackParcels(cfg: Integrations, carrier: CarrierId, trackings: string[]): Promise<TrackResult[]> {
  if (!trackings.length) return [];
  if (carrier === "dhd") return eco.track(cfg.carriers.dhd, trackings);
  if (carrier === "zr_express") return zrTrack(cfg.carriers.zr_express, trackings);
  return yalidineTrack(cfg.carriers.yalidine, trackings);
}

/** Check credentials with a cheap read-only call. */
export async function testCarrier(cfg: Integrations, carrier: CarrierId) {
  if (carrier === "dhd") {
    return eco.validateToken(cfg.carriers.dhd);
  } else if (carrier === "zr_express") {
    const r = (await http(`${ZR_BASE}/token`, { headers: { token: cfg.carriers.zr_express.token, key: cfg.carriers.zr_express.key }, label: "ZR Express" })) as { Statut?: string };
    if (r?.Statut && !/activ/i.test(fold(r.Statut))) throw new ApiError(400, "carrier_auth", `ZR Express: ${r.Statut}`);
  } else {
    await http(`${YAL_BASE}/wilayas/?page_size=1`, { headers: yalHeaders(cfg.carriers.yalidine), label: "Yalidine" });
  }
  return { ok: true };
}
