import {
  pgTable,
  serial,
  integer,
  text,
  boolean,
  timestamp,
  jsonb,
  pgEnum,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const orderStatus = pgEnum("order_status", [
  "pending", // قيد الانتظار
  "callback", // إعادة الاتصال
  "confirmed", // مؤكد
  "cancelled", // ملغى
  "spam", // غير مرغوب فيه
  "shipped", // تم الإنشاء لدى شركة الشحن
  "in_transit", // قيد الانتقال
  "delivered", // تم التوصيل
  "returned", // مسترجع
  "failed", // فشل
]);

export const deliveryType = pgEnum("delivery_type", ["home", "desk"]);

/** best: shows a "best offer" sticker. freeDesk: stop desk delivery is free with this offer. */
export type Offer = { qty: number; price: number; label?: string; best?: boolean; freeDesk?: boolean };
/** Ad pixels for one product or landing page. Tokens enable server-side events (Meta Conversions API, TikTok Events API). */
export type PixelConfig = { metaPixelId?: string; metaToken?: string; metaTestCode?: string; tiktokPixelId?: string; tiktokToken?: string; tiktokTestCode?: string };
/** Sections written by the AI landing page builder (or by hand). */
export type LandingContent = {
  subheadline?: string;
  hook?: string;
  benefits?: { title: string; text: string }[];
  problem?: string;
  solution?: string;
  howToUse?: string[];
  reviews?: { name: string; wilaya: string; text: string }[];
  faq?: { q: string; a: string }[];
  guarantee?: string;
  urgency?: string;
  cta?: string;
};

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const admins = pgTable("admins", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: createdAt(),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  image: text("image"),
  sort: integer("sort").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    categoryId: integer("category_id").references(() => categories.id, { onDelete: "set null" }),
    shortDescription: text("short_description"),
    description: text("description"),
    price: integer("price").notNull(), // DZD, whole dinars
    comparePrice: integer("compare_price"),
    cost: integer("cost"),
    sku: text("sku"),
    stock: integer("stock").notNull().default(0),
    trackStock: boolean("track_stock").notNull().default(true),
    images: jsonb("images").$type<string[]>().notNull().default([]),
    // Tall marketing images stacked on the product page, like the 60hizb reference
    contentImages: jsonb("content_images").$type<string[]>().notNull().default([]),
    offers: jsonb("offers").$type<Offer[]>().notNull().default([]),
    freeShipping: boolean("free_shipping").notNull().default(false),
    featured: boolean("featured").notNull().default(false),
    active: boolean("active").notNull().default(true),
    pixels: jsonb("pixels").$type<PixelConfig>().notNull().default({}),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("products_category_idx").on(t.categoryId)],
);

export const banners = pgTable("banners", {
  id: serial("id").primaryKey(),
  title: text("title"),
  image: text("image").notNull(),
  mobileImage: text("mobile_image"),
  link: text("link"),
  sort: integer("sort").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const landingPages = pgTable(
  "landing_pages",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    headline: text("headline"),
    images: jsonb("images").$type<string[]>().notNull().default([]),
    // Optional price/offer overrides just for this page
    offers: jsonb("offers").$type<Offer[] | null>(),
    content: jsonb("content").$type<LandingContent>().notNull().default({}),
    pixels: jsonb("pixels").$type<PixelConfig>().notNull().default({}),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("landing_product_idx").on(t.productId)],
);

export const wilayas = pgTable("wilayas", {
  code: integer("code").primaryKey(),
  nameAr: text("name_ar").notNull(),
  nameFr: text("name_fr").notNull(),
  homePrice: integer("home_price").notNull().default(800),
  deskPrice: integer("desk_price").notNull().default(500),
  deskAvailable: boolean("desk_available").notNull().default(true),
  active: boolean("active").notNull().default(true),
});

export const communes = pgTable(
  "communes",
  {
    id: serial("id").primaryKey(),
    wilayaCode: integer("wilaya_code")
      .notNull()
      .references(() => wilayas.code),
    nameAr: text("name_ar").notNull(),
    nameFr: text("name_fr").notNull(),
    // null = use the wilaya price
    homePrice: integer("home_price"),
    active: boolean("active").notNull().default(true),
  },
  (t) => [index("communes_wilaya_idx").on(t.wilayaCode)],
);

export const orders = pgTable(
  "orders",
  {
    id: serial("id").primaryKey(),
    customerName: text("customer_name").notNull(),
    phone: text("phone").notNull(),
    wilayaCode: integer("wilaya_code")
      .notNull()
      .references(() => wilayas.code),
    communeId: integer("commune_id").references(() => communes.id),
    address: text("address"),
    deliveryType: deliveryType("delivery_type").notNull().default("home"),
    subtotal: integer("subtotal").notNull(),
    shippingCost: integer("shipping_cost").notNull(),
    discount: integer("discount").notNull().default(0),
    total: integer("total").notNull(),
    status: orderStatus("status").notNull().default("pending"),
    stockReserved: boolean("stock_reserved").notNull().default(false),
    carrier: text("carrier"),
    trackingNumber: text("tracking_number"),
    /** Raw status text last reported by the shipping company */
    carrierStatus: text("carrier_status"),
    carrierSyncedAt: timestamp("carrier_synced_at", { withTimezone: true }),
    note: text("note"), // admin note
    customerNote: text("customer_note"),
    source: text("source"), // e.g. landing page slug, utm_source
    landingPageId: integer("landing_page_id"),
    ip: text("ip"),
    userAgent: text("user_agent"),
    callAttempts: integer("call_attempts").notNull().default(0),
    /** 0-100, higher = more likely fake. Computed when the order is placed. */
    riskScore: integer("risk_score").notNull().default(0),
    riskReasons: jsonb("risk_reasons").$type<string[]>().notNull().default([]),
    sheetSyncedAt: timestamp("sheet_synced_at", { withTimezone: true }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    shippedAt: timestamp("shipped_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("orders_status_idx").on(t.status),
    index("orders_phone_idx").on(t.phone),
    index("orders_created_idx").on(t.createdAt),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
    productName: text("product_name").notNull(),
    quantity: integer("quantity").notNull(),
    unitPrice: integer("unit_price").notNull(),
    lineTotal: integer("line_total").notNull(),
    offerLabel: text("offer_label"),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
);

export const orderEvents = pgTable(
  "order_events",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    fromStatus: orderStatus("from_status"),
    toStatus: orderStatus("to_status"),
    message: text("message"),
    adminId: integer("admin_id").references(() => admins.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("order_events_order_idx").on(t.orderId)],
);

export const abandonedCarts = pgTable(
  "abandoned_carts",
  {
    id: serial("id").primaryKey(),
    token: text("token").notNull(),
    customerName: text("customer_name"),
    phone: text("phone").notNull(),
    wilayaCode: integer("wilaya_code"),
    communeId: integer("commune_id"),
    address: text("address"),
    productId: integer("product_id").references(() => products.id, { onDelete: "cascade" }),
    quantity: integer("quantity").notNull().default(1),
    landingPageId: integer("landing_page_id"),
    recoveredOrderId: integer("recovered_order_id"),
    contacted: boolean("contacted").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("abandoned_token_idx").on(t.token), index("abandoned_phone_idx").on(t.phone)],
);

export const apiTokens = pgTable("api_tokens", {
  id: serial("id").primaryKey(),
  adminId: integer("admin_id")
    .notNull()
    .references(() => admins.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

/** Blocked phone numbers and IP addresses: orders from them are refused at checkout. */
export const blacklist = pgTable(
  "blacklist",
  {
    id: serial("id").primaryKey(),
    kind: text("kind").$type<"phone" | "ip">().notNull(),
    value: text("value").notNull(),
    reason: text("reason"),
    orderId: integer("order_id"),
    hits: integer("hits").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("blacklist_kind_value_idx").on(t.kind, t.value)],
);

/** Web Push subscriptions of admin devices (iPhone home screen app, browsers) for new-order alerts. */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: serial("id").primaryKey(),
    adminId: integer("admin_id")
      .notNull()
      .references(() => admins.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("push_endpoint_idx").on(t.endpoint)],
);
