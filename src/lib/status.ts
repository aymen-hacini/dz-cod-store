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

/**
 * Status tile palette for the admin summary cards: a two-stop gradient per status.
 * Hues follow the order lifecycle: warm for waiting, blue/violet for moving parcels,
 * green for good outcomes, red/orange for losses, slate for spam.
 */
export const STATUS_TILE: Record<OrderStatus, { from: string; to: string }> = {
  pending: { from: "#fbbf24", to: "#f97316" },
  callback: { from: "#38bdf8", to: "#2563eb" },
  confirmed: { from: "#34d399", to: "#0d9488" },
  cancelled: { from: "#fb7185", to: "#be123c" },
  spam: { from: "#94a3b8", to: "#475569" },
  shipped: { from: "#818cf8", to: "#4338ca" },
  in_transit: { from: "#c084fc", to: "#7c3aed" },
  delivered: { from: "#4ade80", to: "#15803d" },
  returned: { from: "#fdba74", to: "#c2410c" },
  failed: { from: "#f87171", to: "#991b1b" },
};
