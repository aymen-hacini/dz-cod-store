/**
 * Server-side ad events, sent to the pixel of the product (or landing page) the visitor saw:
 *  - Meta Conversions API: POST https://graph.facebook.com/{version}/{pixel_id}/events
 *  - TikTok Events API 2.0: POST https://business-api.tiktok.com/open_api/v1.3/event/track/
 *
 * Each event carries the same event_id as the browser pixel event, so Meta and TikTok
 * count it once (deduplication) while still receiving it when the browser pixel is blocked.
 */
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import type { PixelConfig } from "@/db/schema";
import { getIntegrations } from "./integrations";

const GRAPH_VERSION = "v24.0";
const TIMEOUT = 8_000;

export type AdEvent = "PageView" | "ViewContent" | "InitiateCheckout" | "Purchase";
const TIKTOK_NAME: Record<AdEvent, string> = { PageView: "Pageview", ViewContent: "ViewContent", InitiateCheckout: "InitiateCheckout", Purchase: "CompletePayment" };

export type ResolvedPixels = {
  meta: { id: string; token: string; testCode: string } | null;
  tiktok: { id: string; token: string; testCode: string } | null;
};

export type EventInput = {
  event: AdEvent;
  eventId: string;
  url?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  fbp?: string | null;
  fbc?: string | null;
  ttp?: string | null;
  ttclid?: string | null;
  phone?: string | null;
  name?: string | null;
  city?: string | null;
  wilaya?: string | null;
  externalId?: string | null;
  value?: number;
  productId?: number;
  productName?: string;
  quantity?: number;
  orderId?: number;
};

/**
 * Pixel precedence: landing page → product → store-wide. Meta and TikTok are resolved separately,
 * so a product can have its own Meta pixel and still use the store's TikTok pixel.
 */
export async function resolvePixels(opts: { productId?: number | null; landingPageId?: number | null }): Promise<ResolvedPixels> {
  const [cfg, product, landing] = await Promise.all([
    getIntegrations(),
    opts.productId ? db.select({ pixels: t.products.pixels }).from(t.products).where(eq(t.products.id, opts.productId)).then((r) => r[0]?.pixels) : undefined,
    opts.landingPageId ? db.select({ pixels: t.landingPages.pixels }).from(t.landingPages).where(eq(t.landingPages.id, opts.landingPageId)).then((r) => r[0]?.pixels) : undefined,
  ]);
  const g = cfg.pixels;
  const levels: PixelConfig[] = [landing ?? {}, product ?? {}, { metaPixelId: g.metaPixelId, metaToken: g.metaToken, metaTestCode: g.metaTestCode, tiktokPixelId: g.tiktokPixelId, tiktokToken: g.tiktokToken, tiktokTestCode: g.tiktokTestCode }];
  const m = levels.find((l) => l.metaPixelId);
  const k = levels.find((l) => l.tiktokPixelId);
  return {
    meta: m?.metaPixelId ? { id: m.metaPixelId, token: m.metaToken ?? "", testCode: m.metaTestCode ?? "" } : null,
    tiktok: k?.tiktokPixelId ? { id: k.tiktokPixelId, token: k.tiktokToken ?? "", testCode: k.tiktokTestCode ?? "" } : null,
  };
}

/** Browser-safe part: pixel IDs only (never tokens). */
export async function publicPixelsFor(opts: { productId?: number | null; landingPageId?: number | null }) {
  const p = await resolvePixels(opts);
  return { meta: p.meta?.id ?? "", tiktok: p.tiktok?.id ?? "" };
}

const sha = (v: string) => createHash("sha256").update(v.trim().toLowerCase()).digest("hex");

/** Algerian mobile to international digits: 0555123456 → 213555123456. */
export function intlPhone(phone: string) {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = `213${d.slice(1)}`;
  else if (!d.startsWith("213")) d = `213${d}`;
  return d;
}

const nameParts = (n?: string | null) => {
  const p = (n ?? "").trim().split(/\s+/).filter(Boolean);
  return { fn: p[0] ?? "", ln: p.slice(1).join(" ") };
};
const cityKey = (s?: string | null) => (s ?? "").toLowerCase().normalize("NFD").replace(/[^a-z]/g, "");

async function post(url: string, body: unknown, headers: Record<string, string> = {}) {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT),
      cache: "no-store",
    });
    const text = await res.text();
    let data: unknown = text;
    try {
      data = JSON.parse(text);
    } catch {}
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    return { ok: false, status: 0, data: (e as Error).message };
  }
}

export async function sendMeta(px: NonNullable<ResolvedPixels["meta"]>, e: EventInput) {
  if (!px.token) return { skipped: "no_token" as const };
  const { fn, ln } = nameParts(e.name);
  const user_data: Record<string, unknown> = {
    client_ip_address: e.ip || undefined,
    client_user_agent: e.userAgent || undefined,
    fbp: e.fbp || undefined,
    fbc: e.fbc || undefined,
    country: [sha("dz")],
  };
  if (e.phone) user_data.ph = [sha(intlPhone(e.phone))];
  if (fn) user_data.fn = [sha(fn)];
  if (ln) user_data.ln = [sha(ln)];
  if (cityKey(e.city)) user_data.ct = [sha(cityKey(e.city))];
  if (e.externalId) user_data.external_id = [sha(e.externalId)];
  const custom_data: Record<string, unknown> = { currency: "DZD" };
  if (e.value !== undefined) custom_data.value = e.value;
  if (e.productId) {
    custom_data.content_ids = [String(e.productId)];
    custom_data.content_type = "product";
    custom_data.contents = [{ id: String(e.productId), quantity: e.quantity ?? 1 }];
  }
  if (e.productName) custom_data.content_name = e.productName;
  if (e.quantity) custom_data.num_items = e.quantity;
  if (e.orderId) custom_data.order_id = String(e.orderId);
  const body: Record<string, unknown> = {
    data: [
      {
        event_name: e.event,
        event_time: Math.floor(Date.now() / 1000),
        event_id: e.eventId,
        action_source: "website",
        event_source_url: e.url || undefined,
        user_data,
        custom_data,
      },
    ],
  };
  if (px.testCode) body.test_event_code = px.testCode;
  return post(`https://graph.facebook.com/${GRAPH_VERSION}/${px.id}/events?access_token=${encodeURIComponent(px.token)}`, body);
}

export async function sendTikTok(px: NonNullable<ResolvedPixels["tiktok"]>, e: EventInput) {
  if (!px.token) return { skipped: "no_token" as const };
  const user: Record<string, unknown> = {
    ip: e.ip || undefined,
    user_agent: e.userAgent || undefined,
    ttp: e.ttp || undefined,
    ttclid: e.ttclid || undefined,
  };
  if (e.phone) user.phone = sha(`+${intlPhone(e.phone)}`);
  if (e.externalId) user.external_id = sha(e.externalId);
  const properties: Record<string, unknown> = { currency: "DZD", content_type: "product" };
  if (e.value !== undefined) properties.value = e.value;
  if (e.productId) properties.contents = [{ content_id: String(e.productId), content_name: e.productName, quantity: e.quantity ?? 1 }];
  if (e.orderId) properties.order_id = String(e.orderId);
  const body: Record<string, unknown> = {
    event_source: "web",
    event_source_id: px.id,
    data: [
      {
        event: TIKTOK_NAME[e.event],
        event_time: Math.floor(Date.now() / 1000),
        event_id: e.eventId,
        user,
        properties,
        page: e.url ? { url: e.url } : undefined,
      },
    ],
  };
  if (px.testCode) body.test_event_code = px.testCode;
  return post("https://business-api.tiktok.com/open_api/v1.3/event/track/", body, { "Access-Token": px.token });
}

/** Send one event to the resolved Meta and TikTok pixels. Never throws. */
export async function sendServerEvent(pixels: ResolvedPixels, e: EventInput) {
  const [meta, tiktok] = await Promise.all([pixels.meta ? sendMeta(pixels.meta, e) : null, pixels.tiktok ? sendTikTok(pixels.tiktok, e) : null]);
  for (const [name, r] of [["meta", meta], ["tiktok", tiktok]] as const) {
    if (r && "ok" in r && (!r.ok || (name === "tiktok" && (r.data as { code?: number })?.code))) console.warn(`[capi] ${name} ${e.event} failed`, r.status, JSON.stringify(r.data).slice(0, 300));
  }
  return { meta, tiktok };
}

/** Purchase event for a new order, with hashed customer data. Called after checkout. */
export async function purchaseEvent(orderId: number, ctx: { url?: string | null; fbp?: string | null; fbc?: string | null; ttp?: string | null; ttclid?: string | null }) {
  try {
    const [o] = await db
      .select({
        id: t.orders.id,
        total: t.orders.total,
        phone: t.orders.phone,
        name: t.orders.customerName,
        ip: t.orders.ip,
        ua: t.orders.userAgent,
        landingPageId: t.orders.landingPageId,
        wilaya: t.wilayas.nameFr,
        city: t.communes.nameFr,
      })
      .from(t.orders)
      .leftJoin(t.wilayas, eq(t.wilayas.code, t.orders.wilayaCode))
      .leftJoin(t.communes, eq(t.communes.id, t.orders.communeId))
      .where(eq(t.orders.id, orderId));
    if (!o) return;
    const [item] = await db.select().from(t.orderItems).where(eq(t.orderItems.orderId, orderId)).limit(1);
    const pixels = await resolvePixels({ productId: item?.productId, landingPageId: o.landingPageId });
    if (!pixels.meta?.token && !pixels.tiktok?.token) return;
    return await sendServerEvent(pixels, {
      event: "Purchase",
      eventId: `Purchase-${o.id}`,
      url: ctx.url,
      ip: o.ip,
      userAgent: o.ua,
      fbp: ctx.fbp,
      fbc: ctx.fbc,
      ttp: ctx.ttp,
      ttclid: ctx.ttclid,
      phone: o.phone,
      name: o.name,
      city: o.city,
      wilaya: o.wilaya,
      externalId: o.phone,
      value: o.total,
      productId: item?.productId ?? undefined,
      productName: item?.productName,
      quantity: item?.quantity,
      orderId: o.id,
    });
  } catch (e) {
    console.warn("[capi] purchase", (e as Error).message);
  }
}
