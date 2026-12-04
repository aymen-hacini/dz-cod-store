/** Fire a marketing event on every installed pixel (Meta, TikTok, Google Analytics). Safe to call anywhere on the client. */
type Params = { value?: number; currency?: string; content_ids?: string[]; content_name?: string; content_type?: string; num_items?: number; order_id?: string };

type W = Window & { fbq?: (...a: unknown[]) => void; ttq?: { track: (e: string, p?: unknown, o?: unknown) => void }; gtag?: (...a: unknown[]) => void };

const TT: Record<string, string> = { ViewContent: "ViewContent", InitiateCheckout: "InitiateCheckout", Purchase: "CompletePayment", AddToCart: "AddToCart" };
const GA: Record<string, string> = { ViewContent: "view_item", InitiateCheckout: "begin_checkout", Purchase: "purchase", AddToCart: "add_to_cart" };

export function track(event: "ViewContent" | "InitiateCheckout" | "Purchase" | "AddToCart", p: Params = {}) {
  if (typeof window === "undefined") return;
  const w = window as W;
  const params = { currency: "DZD", ...p };
  try {
    w.fbq?.("track", event, params, p.order_id ? { eventID: `${event}-${p.order_id}` } : undefined);
  } catch {}
  try {
    w.ttq?.track(TT[event] ?? event, {
      value: params.value,
      currency: params.currency,
      content_type: "product",
      contents: p.content_ids?.map((id) => ({ content_id: id, content_name: p.content_name, quantity: p.num_items ?? 1 })),
    }, p.order_id ? { event_id: `${event}-${p.order_id}` } : undefined);
  } catch {}
  try {
    w.gtag?.("event", GA[event] ?? event, {
      currency: params.currency,
      value: params.value,
      transaction_id: p.order_id,
      items: p.content_ids?.map((id) => ({ item_id: id, item_name: p.content_name, quantity: p.num_items ?? 1 })),
    });
  } catch {}
}
