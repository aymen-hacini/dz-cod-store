/**
 * Browser ad pixels (Meta, TikTok, Google Analytics) with one active pixel set per page:
 * a product or landing page registers its own pixels, which win over the store-wide ones.
 * Every event goes only to the active pixels (fbq trackSingle / ttq.instance), and, when the
 * pixel has a server token, a copy is sent to /api/v1/events with the same event ID
 * so Meta / TikTok deduplicate it.
 */
type Params = { value?: number; currency?: string; content_ids?: string[]; content_name?: string; content_type?: string; num_items?: number; order_id?: string };
export type EventName = "PageView" | "ViewContent" | "InitiateCheckout" | "Purchase" | "AddToCart";

type TTInstance = { track: (e: string, p?: unknown, o?: unknown) => void; page: () => void };
type W = Window & {
  fbq?: ((...a: unknown[]) => void) & { loaded?: boolean; queue?: unknown[] };
  _fbq?: unknown;
  ttq?: TTInstance & { load: (id: string) => void; instance: (id: string) => TTInstance; _i?: Record<string, unknown> };
  gtag?: (...a: unknown[]) => void;
  dataLayer?: unknown[];
  TiktokAnalyticsObject?: string;
};

export type PixelSet = {
  meta: string;
  tiktok: string;
  ga: string;
  /** A server token exists for these pixels: mirror events to /api/v1/events. */
  server?: boolean;
  productId?: number;
  landingPageId?: number | null;
  productName?: string;
};

const TT: Record<string, string> = { ViewContent: "ViewContent", InitiateCheckout: "InitiateCheckout", Purchase: "CompletePayment", AddToCart: "AddToCart" };
const GA: Record<string, string> = { ViewContent: "view_item", InitiateCheckout: "begin_checkout", Purchase: "purchase", AddToCart: "add_to_cart", PageView: "page_view" };

const w = () => window as W;
const inited = { meta: new Set<string>(), tiktok: new Set<string>(), ga: new Set<string>() };

function addScript(src: string) {
  const s = document.createElement("script");
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

function initMeta(id: string) {
  const win = w();
  if (!win.fbq) {
    // Official Meta Pixel base code, without the automatic init/PageView.
    const n = function (...args: unknown[]) {
      const f = n as unknown as { callMethod?: (...a: unknown[]) => void; queue: unknown[] };
      if (f.callMethod) f.callMethod(...args);
      else f.queue.push(args);
    } as unknown as NonNullable<W["fbq"]> & { push: unknown; loaded: boolean; version: string; queue: unknown[] };
    n.push = n;
    n.loaded = true;
    n.version = "2.0";
    n.queue = [];
    win.fbq = n;
    if (!win._fbq) win._fbq = n;
    addScript("https://connect.facebook.net/en_US/fbevents.js");
  }
  if (!inited.meta.has(id)) {
    win.fbq!("init", id);
    inited.meta.add(id);
  }
}

function initTikTok(id: string) {
  const win = w();
  if (!win.ttq) {
    // Official TikTok Pixel base code, without the automatic load/page.
    const t = "ttq";
    win.TiktokAnalyticsObject = t;
    const ttq = ((win as unknown as Record<string, unknown>)[t] = (win as unknown as Record<string, unknown>)[t] || []) as unknown[] & Record<string, unknown>;
    const methods = ["page", "track", "identify", "instances", "debug", "on", "off", "once", "ready", "alias", "group", "enableCookie", "disableCookie", "holdConsent", "revokeConsent", "grantConsent"];
    const setAndDefer = (o: Record<string, unknown> & unknown[], m: string) => {
      o[m] = (...a: unknown[]) => o.push([m, ...a]);
    };
    methods.forEach((m) => setAndDefer(ttq, m));
    ttq.instance = (k: string) => {
      const e = ((ttq._i as Record<string, unknown[]>)[k] || []) as unknown[] & Record<string, unknown>;
      methods.forEach((m) => setAndDefer(e, m));
      return e;
    };
    ttq.load = (e: string, n?: unknown) => {
      const r = "https://analytics.tiktok.com/i18n/pixel/events.js";
      ttq._i = (ttq._i as object) || {};
      const inst = [] as unknown as unknown[] & Record<string, unknown>;
      inst._u = r;
      (ttq._i as Record<string, unknown>)[e] = inst;
      ttq._t = (ttq._t as object) || {};
      (ttq._t as Record<string, number>)[e] = +new Date();
      ttq._o = (ttq._o as object) || {};
      (ttq._o as Record<string, unknown>)[e] = n || {};
      addScript(`${r}?sdkid=${e}&lib=${t}`);
    };
  }
  if (!inited.tiktok.has(id)) {
    win.ttq!.load(id);
    inited.tiktok.add(id);
  }
}

function initGa(id: string) {
  const win = w();
  if (inited.ga.has(id)) return;
  if (!win.gtag) {
    win.dataLayer = win.dataLayer || [];
    win.gtag = function (...args: unknown[]) {
      // gtag needs the real `arguments` object
      // eslint-disable-next-line prefer-rest-params
      win.dataLayer!.push(arguments);
      void args;
    };
    win.gtag("js", new Date());
    addScript(`https://www.googletagmanager.com/gtag/js?id=${id}`);
  }
  win.gtag("config", id, { send_page_view: false });
  inited.ga.add(id);
}

// ---------------------------------------------------------------- registry
const regs = new Map<number, { prio: number; set: PixelSet }>();
let seq = 0;

export function registerPixels(prio: number, set: PixelSet) {
  const key = ++seq;
  regs.set(key, { prio, set });
  if (set.meta) initMeta(set.meta);
  if (set.tiktok) initTikTok(set.tiktok);
  if (set.ga) initGa(set.ga);
  return () => {
    regs.delete(key);
  };
}

function active(): PixelSet | null {
  let best: { prio: number; set: PixelSet } | null = null;
  for (const r of regs.values()) if (!best || r.prio >= best.prio) best = r;
  return best?.set ?? null;
}

let lastPath = "";
/** Called after every navigation once all pixel sets of the new page are registered. */
export function schedulePageView(path: string) {
  setTimeout(() => {
    if (lastPath === path) return;
    lastPath = path;
    send("PageView", {});
  }, 0);
}

/** Remember ad click ids from the URL so the server can attach them to its events. */
export function rememberClickIds() {
  try {
    const q = new URLSearchParams(location.search);
    const set = (k: string, v: string) => (document.cookie = `${k}=${encodeURIComponent(v)}; path=/; max-age=${90 * 86400}; samesite=lax`);
    const ttclid = q.get("ttclid");
    if (ttclid) set("ttclid", ttclid);
    const fbclid = q.get("fbclid");
    if (fbclid && !document.cookie.includes("_fbc=")) set("_fbc", `fb.1.${Date.now()}.${fbclid}`);
  } catch {}
}

const newId = (event: string) => `${event}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

function send(event: EventName, p: Params) {
  const a = active();
  if (!a) return;
  const win = w();
  const params = { currency: "DZD", ...p };
  const eventID = p.order_id ? `${event}-${p.order_id}` : newId(event);
  const fbParams = event === "PageView" ? {} : params;
  if (a.meta) {
    try {
      win.fbq?.("trackSingle", a.meta, event, fbParams, { eventID });
    } catch {}
  }
  if (a.tiktok) {
    try {
      const inst = win.ttq?.instance(a.tiktok);
      if (event === "PageView") inst?.page();
      else
        inst?.track(
          TT[event] ?? event,
          {
            value: params.value,
            currency: params.currency,
            content_type: "product",
            contents: p.content_ids?.map((id) => ({ content_id: id, content_name: p.content_name, quantity: p.num_items ?? 1 })),
          },
          { event_id: eventID },
        );
    } catch {}
  }
  if (a.ga) {
    try {
      win.gtag?.(
        "event",
        GA[event] ?? event,
        event === "PageView"
          ? { page_path: location.pathname, send_to: a.ga }
          : {
              send_to: a.ga,
              currency: params.currency,
              value: params.value,
              transaction_id: p.order_id,
              items: p.content_ids?.map((id) => ({ item_id: id, item_name: p.content_name, quantity: p.num_items ?? 1 })),
            },
      );
    } catch {}
  }
  // Server copy (Purchase is sent by the server itself when the order is saved).
  if (a.server && event !== "Purchase" && event !== "AddToCart" && (a.meta || a.tiktok)) {
    try {
      const body = JSON.stringify({
        event,
        eventId: eventID,
        productId: a.productId ?? (p.content_ids?.[0] ? Number(p.content_ids[0]) : undefined),
        landingPageId: a.landingPageId ?? undefined,
        productName: p.content_name ?? a.productName,
        value: p.value,
        quantity: p.num_items,
        url: location.href,
      });
      fetch("/api/v1/events", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
    } catch {}
  }
}

/** Fire a marketing event on the page's active pixels. Safe to call anywhere on the client. */
export function track(event: Exclude<EventName, "PageView">, p: Params = {}) {
  if (typeof window === "undefined") return;
  send(event, p);
}
