export const ORDER_STATUSES = [
  "pending",
  "callback",
  "confirmed",
  "cancelled",
  "spam",
  "shipped",
  "in_transit",
  "delivered",
  "returned",
  "failed",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "قيد الانتظار",
  callback: "إعادة الاتصال",
  confirmed: "مؤكد",
  cancelled: "ملغى",
  spam: "غير مرغوب فيه",
  shipped: "تم الإنشاء",
  in_transit: "قيد الانتقال",
  delivered: "تم التوصيل",
  returned: "مسترجع",
  failed: "فشل",
};

export const STATUS_COLORS: Record<OrderStatus, string> = {
  pending: "bg-amber-100 text-amber-800",
  callback: "bg-sky-100 text-sky-800",
  confirmed: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-rose-100 text-rose-800",
  spam: "bg-zinc-200 text-zinc-700",
  shipped: "bg-indigo-100 text-indigo-800",
  in_transit: "bg-violet-100 text-violet-800",
  delivered: "bg-green-600 text-white",
  returned: "bg-orange-100 text-orange-800",
  failed: "bg-red-600 text-white",
};

/**
 * Allowed manual transitions. "shipped" is NOT reachable through a plain status
 * change: it only happens through the ship action, which requires "confirmed".
 */
export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["confirmed", "callback", "cancelled", "spam"],
  callback: ["confirmed", "callback", "cancelled", "spam", "pending"],
  confirmed: ["cancelled", "pending", "callback"],
  cancelled: ["pending", "confirmed"],
  spam: ["pending"],
  shipped: ["in_transit", "delivered", "returned", "failed"],
  in_transit: ["delivered", "returned", "failed"],
  delivered: ["returned"],
  returned: [],
  failed: ["returned", "confirmed"],
};

/** Statuses where stock is held for the order. */
export const STOCK_HOLDING: OrderStatus[] = ["confirmed", "shipped", "in_transit", "delivered", "failed"];

export const CARRIERS = [
  { id: "yalidine", name: "Yalidine" },
  { id: "zr_express", name: "ZR Express" },
  { id: "dhd", name: "DHD Express" },
  { id: "other", name: "أخرى" },
] as const;
