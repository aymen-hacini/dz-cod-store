/* OpenAPI 3.1 description of the store API (v1). Served at /api/v1/openapi.json and rendered at /docs. */

type Schema = Record<string, unknown>;
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: Schema, description = "OK") => ({ description, content: { "application/json": { schema } } });
const body = (schema: Schema, required = true) => ({ required, content: { "application/json": { schema } } });
const idParam = (name = "id", description = "ID") => ({ name, in: "path", required: true, schema: { type: "integer" }, description });
const slugParam = { name: "slug", in: "path", required: true, schema: { type: "string" } };
const q = (name: string, type: string, description?: string, extra: Schema = {}) => ({ name, in: "query", required: false, schema: { type, ...extra }, description });
const paged = (item: string) => ({
  type: "object",
  properties: { items: { type: "array", items: ref(item) }, page: { type: "integer" }, limit: { type: "integer" }, total: { type: "integer" } },
});
const list = (item: string) => ({ type: "object", properties: { items: { type: "array", items: ref(item) } } });
const errors = {
  "401": { description: "Missing or invalid token", content: { "application/json": { schema: ref("Error") } } },
  "404": { description: "Not found", content: { "application/json": { schema: ref("Error") } } },
  "422": { description: "Validation error", content: { "application/json": { schema: ref("Error") } } },
};
const admin = { security: [{ bearer: [] }, { cookie: [] }] };

const STATUSES = ["pending", "callback", "confirmed", "cancelled", "spam", "shipped", "in_transit", "delivered", "returned", "failed"];

export function openapiSpec(baseUrl: string) {
  return {
    openapi: "3.1.0",
    info: {
      title: "DZ COD Store API",
      version: "1.0.0",
      description: [
        "REST API for the store: catalog, cash-on-delivery checkout, and the admin back office.",
        "",
        "**Public endpoints** (catalog, locations, checkout) need no authentication and allow CORS, so a mobile app or another site can use them directly.",
        "",
        "**Admin endpoints** (`/admin/*`) need `Authorization: Bearer <token>`. Get a token from `POST /auth/login` (valid 30 days) or create a long-lived `sk_...` key in Admin → Settings → API keys.",
        "",
        "Money is always an integer in Algerian dinars (DZD). Dates are ISO 8601 UTC. Errors share one shape: `{ \"error\": { \"code\", \"message\", \"details\" } }` with Arabic messages.",
        "",
        "**Order rule:** an order can only be sent to a shipping company (`POST /admin/orders/{id}/ship`) when its status is `confirmed`; otherwise the API answers `409 not_confirmed`.",
      ].join("\n"),
    },
    servers: [{ url: `${baseUrl}/api/v1` }],
    tags: [
      { name: "Store", description: "Public store data" },
      { name: "Catalog", description: "Products, categories, banners, landing pages" },
      { name: "Locations", description: "Wilayas, baladiyas and shipping prices" },
      { name: "Checkout", description: "Quote, place orders, abandoned carts" },
      { name: "Auth", description: "Admin login and tokens" },
      { name: "Admin: Orders" },
      { name: "Admin: Abandoned carts" },
      { name: "Admin: Products" },
      { name: "Admin: Categories" },
      { name: "Admin: Banners" },
      { name: "Admin: Landing pages" },
      { name: "Admin: Shipping" },
      { name: "Admin: Stats" },
      { name: "Admin: Settings" },
    ],
    components: {
      securitySchemes: {
        bearer: { type: "http", scheme: "bearer", description: "JWT from /auth/login, or an sk_ API key" },
        cookie: { type: "apiKey", in: "cookie", name: "admin_session", description: "Browser session used by the admin panel" },
      },
      schemas: {
        Error: {
          type: "object",
          properties: {
            error: {
              type: "object",
              properties: { code: { type: "string", examples: ["validation_error", "not_found", "not_confirmed", "invalid_transition", "unauthorized"] }, message: { type: "string" }, details: {} },
            },
          },
        },
        Offer: { type: "object", required: ["qty", "price"], properties: { qty: { type: "integer", examples: [2] }, price: { type: "integer", description: "Total price for that quantity", examples: [7000] }, label: { type: "string", examples: ["باكين (وفر 800 د.ج)"] } } },
        Settings: {
          type: "object",
          properties: {
            storeName: { type: "string" }, tagline: { type: ["string", "null"] }, logo: { type: ["string", "null"] }, phone: { type: ["string", "null"] }, whatsapp: { type: ["string", "null"] },
            facebook: { type: ["string", "null"] }, instagram: { type: ["string", "null"] }, tiktok: { type: ["string", "null"] }, primaryColor: { type: "string" }, announcement: { type: ["string", "null"] },
            thankYouMessage: { type: "string" }, askCommune: { type: "boolean" }, allowDesk: { type: "boolean" },
          },
        },
        Category: { type: "object", properties: { id: { type: "integer" }, name: { type: "string" }, slug: { type: "string" }, image: { type: ["string", "null"] } } },
        Banner: { type: "object", properties: { id: { type: "integer" }, title: { type: ["string", "null"] }, image: { type: "string" }, mobileImage: { type: ["string", "null"] }, link: { type: ["string", "null"] } } },
        Product: {
          type: "object",
          properties: {
            id: { type: "integer" }, name: { type: "string" }, slug: { type: "string" }, categoryId: { type: ["integer", "null"] }, shortDescription: { type: ["string", "null"] }, description: { type: ["string", "null"] },
            price: { type: "integer" }, comparePrice: { type: ["integer", "null"] }, images: { type: "array", items: { type: "string" } }, contentImages: { type: "array", items: { type: "string" }, description: "Tall images stacked on the product page" },
            offers: { type: "array", items: ref("Offer") }, freeShipping: { type: "boolean" }, featured: { type: "boolean" }, inStock: { type: "boolean" },
          },
        },
        ProductInput: {
          type: "object",
          required: ["name", "price"],
          properties: {
            name: { type: "string" }, slug: { type: "string" }, categoryId: { type: ["integer", "null"] }, shortDescription: { type: ["string", "null"] }, description: { type: ["string", "null"] },
            price: { type: "integer" }, comparePrice: { type: ["integer", "null"] }, cost: { type: ["integer", "null"] }, sku: { type: ["string", "null"] }, stock: { type: "integer" }, trackStock: { type: "boolean" },
            images: { type: "array", items: { type: "string" } }, contentImages: { type: "array", items: { type: "string" } }, offers: { type: "array", items: ref("Offer") },
            freeShipping: { type: "boolean" }, featured: { type: "boolean" }, active: { type: "boolean" },
          },
        },
        AdminProduct: { allOf: [ref("ProductInput"), { type: "object", properties: { id: { type: "integer" }, createdAt: { type: "string", format: "date-time" }, updatedAt: { type: "string", format: "date-time" } } }] },
        LandingPage: {
          type: "object",
          properties: { id: { type: "integer" }, slug: { type: "string" }, title: { type: "string" }, headline: { type: ["string", "null"] }, images: { type: "array", items: { type: "string" } }, product: ref("Product") },
        },
        LandingPageInput: {
          type: "object",
          required: ["title", "productId"],
          properties: { title: { type: "string" }, slug: { type: "string" }, productId: { type: "integer" }, headline: { type: ["string", "null"] }, images: { type: "array", items: { type: "string" } }, offers: { type: ["array", "null"], items: ref("Offer") }, active: { type: "boolean" } },
        },
        Wilaya: { type: "object", properties: { code: { type: "integer", examples: [16] }, nameAr: { type: "string", examples: ["الجزائر"] }, nameFr: { type: "string", examples: ["Alger"] }, homePrice: { type: "integer" }, deskPrice: { type: ["integer", "null"], description: "null when stop-desk is not available" } } },
        Commune: { type: "object", properties: { id: { type: "integer" }, nameAr: { type: "string" }, nameFr: { type: "string" }, homePrice: { type: ["integer", "null"], description: "Home-delivery override; null = wilaya price" } } },
        QuoteInput: {
          type: "object",
          required: ["productId", "wilayaCode"],
          properties: { productId: { type: "integer" }, quantity: { type: "integer", default: 1 }, wilayaCode: { type: "integer" }, communeId: { type: ["integer", "null"] }, deliveryType: { enum: ["home", "desk"], default: "home" }, landingPageId: { type: ["integer", "null"] } },
        },
        Quote: { type: "object", properties: { subtotal: { type: "integer" }, shippingCost: { type: "integer" }, total: { type: "integer" }, offerLabel: { type: ["string", "null"] } } },
        CheckoutInput: {
          type: "object",
          required: ["productId", "customerName", "phone", "wilayaCode"],
          properties: {
            productId: { type: "integer" }, quantity: { type: "integer", default: 1, minimum: 1, maximum: 50 }, customerName: { type: "string", minLength: 2 },
            phone: { type: "string", description: "Algerian mobile, 05/06/07 + 8 digits. +213 and spaces are accepted and normalised.", examples: ["0550123456"] },
            wilayaCode: { type: "integer" }, communeId: { type: ["integer", "null"] }, address: { type: ["string", "null"] }, deliveryType: { enum: ["home", "desk"], default: "home" },
            customerNote: { type: ["string", "null"] }, landingPageId: { type: ["integer", "null"] }, source: { type: ["string", "null"], description: "utm_source or similar" },
            draftToken: { type: ["string", "null"], description: "Token used with /checkout/drafts, marks the abandoned cart as recovered" },
          },
        },
        DraftInput: {
          type: "object",
          required: ["token", "productId", "phone"],
          properties: { token: { type: "string", minLength: 8 }, productId: { type: "integer" }, quantity: { type: "integer" }, customerName: { type: ["string", "null"] }, phone: { type: "string" }, wilayaCode: { type: ["integer", "null"] }, communeId: { type: ["integer", "null"] }, address: { type: ["string", "null"] }, landingPageId: { type: ["integer", "null"] } },
        },
        OrderStatus: { enum: STATUSES, description: "pending قيد الانتظار, callback إعادة الاتصال, confirmed مؤكد, cancelled ملغى, spam غير مرغوب فيه, shipped تم الإنشاء, in_transit قيد الانتقال, delivered تم التوصيل, returned مسترجع, failed فشل" },
        OrderRow: {
          type: "object",
          properties: {
            id: { type: "integer" }, customerName: { type: "string" }, phone: { type: "string" }, wilayaCode: { type: "integer" }, wilayaName: { type: "string" }, communeName: { type: ["string", "null"] },
            address: { type: ["string", "null"] }, deliveryType: { enum: ["home", "desk"] }, subtotal: { type: "integer" }, shippingCost: { type: "integer" }, total: { type: "integer" }, status: ref("OrderStatus"),
            carrier: { type: ["string", "null"] }, trackingNumber: { type: ["string", "null"] }, note: { type: ["string", "null"] }, callAttempts: { type: "integer" }, source: { type: ["string", "null"] },
            products: { type: "string", description: "Summary, e.g. 'Name ×2'" }, createdAt: { type: "string", format: "date-time" },
          },
        },
        OrderDetail: {
          allOf: [
            ref("OrderRow"),
            {
              type: "object",
              properties: {
                communeId: { type: ["integer", "null"] }, discount: { type: "integer" }, customerNote: { type: ["string", "null"] },
                items: { type: "array", items: { type: "object", properties: { id: { type: "integer" }, productId: { type: ["integer", "null"] }, productName: { type: "string" }, quantity: { type: "integer" }, unitPrice: { type: "integer" }, lineTotal: { type: "integer" }, offerLabel: { type: ["string", "null"] } } } },
                events: { type: "array", items: { type: "object", properties: { fromStatus: { type: ["string", "null"] }, toStatus: { type: ["string", "null"] }, message: { type: ["string", "null"] }, adminName: { type: ["string", "null"] }, createdAt: { type: "string" } } } },
                previousOrders: { type: "array", items: { type: "object", properties: { id: { type: "integer" }, status: ref("OrderStatus"), total: { type: "integer" }, createdAt: { type: "string" } } } },
              },
            },
          ],
        },
        OrderPatch: {
          type: "object",
          properties: {
            customerName: { type: "string" }, phone: { type: "string" }, wilayaCode: { type: "integer" }, communeId: { type: ["integer", "null"] }, address: { type: ["string", "null"] }, deliveryType: { enum: ["home", "desk"] },
            note: { type: ["string", "null"] }, shippingCost: { type: "integer" }, discount: { type: "integer" },
            items: { type: "array", items: { type: "object", required: ["productId", "quantity"], properties: { productId: { type: "integer" }, quantity: { type: "integer" }, unitPrice: { type: "integer" } } } },
            recalculateShipping: { type: "boolean" },
          },
          description: "Orders already at the shipping company only accept `note`. Changing wilaya/commune/delivery type recalculates shipping unless shippingCost is sent.",
        },
        AbandonedCart: {
          type: "object",
          properties: { id: { type: "integer" }, customerName: { type: ["string", "null"] }, phone: { type: "string" }, wilayaCode: { type: ["integer", "null"] }, wilayaName: { type: ["string", "null"] }, productId: { type: ["integer", "null"] }, productName: { type: ["string", "null"] }, quantity: { type: "integer" }, contacted: { type: "boolean" }, updatedAt: { type: "string" } },
        },
      },
    },
    paths: {
      "/health": { get: { tags: ["Store"], summary: "Health check", responses: { "200": json({ type: "object", properties: { ok: { type: "boolean" } } }) } } },
      "/store": { get: { tags: ["Store"], summary: "Store info and checkout options", responses: { "200": json(ref("Settings")) } } },
      "/categories": { get: { tags: ["Catalog"], summary: "List categories", responses: { "200": json(list("Category")) } } },
      "/categories/{slug}": { get: { tags: ["Catalog"], summary: "Category with its products", parameters: [slugParam, q("page", "integer"), q("limit", "integer")], responses: { "200": json({ type: "object", properties: { category: ref("Category"), products: paged("Product") } }), ...errors } } },
      "/products": {
        get: {
          tags: ["Catalog"], summary: "List products",
          parameters: [q("category", "string", "Category slug"), q("featured", "boolean"), q("q", "string", "Search by name"), q("page", "integer"), q("limit", "integer", "Max 100")],
          responses: { "200": json(paged("Product")) },
        },
      },
      "/products/{slug}": { get: { tags: ["Catalog"], summary: "Product by slug", parameters: [slugParam], responses: { "200": json(ref("Product")), ...errors } } },
      "/banners": { get: { tags: ["Catalog"], summary: "Homepage banners", responses: { "200": json(list("Banner")) } } },
      "/landing-pages/{slug}": { get: { tags: ["Catalog"], summary: "Landing page with its product and offers", parameters: [slugParam], responses: { "200": json(ref("LandingPage")), ...errors } } },
      "/locations/wilayas": { get: { tags: ["Locations"], summary: "Active wilayas with shipping prices", responses: { "200": json(list("Wilaya")) } } },
      "/locations/wilayas/{code}/communes": { get: { tags: ["Locations"], summary: "Baladiyas of a wilaya", parameters: [idParam("code", "Wilaya code (1-58)")], responses: { "200": json(list("Commune")) } } },
      "/checkout/quote": { post: { tags: ["Checkout"], summary: "Price + shipping + total", requestBody: body(ref("QuoteInput")), responses: { "200": json(ref("Quote")), ...errors } } },
      "/checkout/orders": {
        post: {
          tags: ["Checkout"], summary: "Place a cash-on-delivery order",
          description: "Prices are always recalculated on the server. A second order with the same phone and product within 30 minutes returns the first order with `duplicate: true`. Rate limited to 10 per IP per 10 minutes.",
          requestBody: body(ref("CheckoutInput")),
          responses: { "201": json({ type: "object", properties: { orderId: { type: "integer" }, total: { type: "integer" }, duplicate: { type: "boolean" } } }, "Created"), "409": { description: "Out of stock" }, "429": { description: "Too many requests" }, ...errors },
        },
      },
      "/checkout/drafts": { post: { tags: ["Checkout"], summary: "Save a partly filled form (abandoned cart)", description: "Call it while the visitor types. Ignored until the phone is valid. Same token = same cart.", requestBody: body(ref("DraftInput")), responses: { "200": json({ type: "object", properties: { saved: { type: "boolean" } } }) } } },

      "/auth/login": {
        post: {
          tags: ["Auth"], summary: "Log in and get a Bearer token (30 days)",
          requestBody: body({ type: "object", required: ["email", "password"], properties: { email: { type: "string" }, password: { type: "string" }, cookie: { type: "boolean", description: "Also set the browser session cookie" } } }),
          responses: { "200": json({ type: "object", properties: { token: { type: "string" }, admin: { type: "object", properties: { id: { type: "integer" }, email: { type: "string" }, name: { type: "string" } } } } }), "401": errors["401"] },
        },
      },
      "/auth/logout": { post: { tags: ["Auth"], summary: "Clear the browser session cookie", responses: { "200": json({}) } } },
      "/auth/me": { get: { tags: ["Auth"], ...admin, summary: "Current admin", responses: { "200": json({}), "401": errors["401"] } } },
      "/auth/password": { post: { tags: ["Auth"], ...admin, summary: "Change password", requestBody: body({ type: "object", properties: { currentPassword: { type: "string" }, newPassword: { type: "string", minLength: 8 } } }), responses: { "200": json({}) } } },
      "/admin/api-tokens": {
        get: { tags: ["Auth"], ...admin, summary: "List API keys", responses: { "200": json({}) } },
        post: { tags: ["Auth"], ...admin, summary: "Create an sk_ API key (returned once)", requestBody: body({ type: "object", properties: { name: { type: "string" } } }), responses: { "201": json({ type: "object", properties: { id: { type: "integer" }, token: { type: "string" } } }) } },
      },
      "/admin/api-tokens/{id}": { delete: { tags: ["Auth"], ...admin, summary: "Revoke an API key", parameters: [idParam()], responses: { "200": json({}) } } },

      "/admin/orders": {
        get: {
          tags: ["Admin: Orders"], ...admin, summary: "List orders",
          parameters: [
            q("status", "string", "One status", { enum: STATUSES }), q("q", "string", "Name, phone, #id or tracking number"), q("wilayaCode", "integer"), q("productId", "integer"),
            q("from", "string", "ISO date", { format: "date-time" }), q("to", "string", "ISO date", { format: "date-time" }), q("page", "integer"), q("limit", "integer", "Max 500"),
          ],
          responses: { "200": json(paged("OrderRow")), ...errors },
        },
        post: { tags: ["Admin: Orders"], ...admin, summary: "Create an order by hand (phone / WhatsApp)", requestBody: body({ allOf: [ref("CheckoutInput"), { type: "object", properties: { shippingCost: { type: "integer" }, note: { type: "string" } } }] }), responses: { "201": json({}), ...errors } },
      },
      "/admin/orders/counts": { get: { tags: ["Admin: Orders"], ...admin, summary: "Order count per status (status tabs)", description: "Accepts the same filters as the list.", responses: { "200": json({ type: "object", additionalProperties: { type: "integer" } }) } } },
      "/admin/orders/export": { get: { tags: ["Admin: Orders"], ...admin, summary: "Export CSV", parameters: [q("ids", "string", "Comma-separated ids"), q("status", "string")], responses: { "200": { description: "CSV file", content: { "text/csv": {} } } } } },
      "/admin/orders/bulk": {
        post: {
          tags: ["Admin: Orders"], ...admin, summary: "Bulk action on many orders",
          description: "Runs per order; one failure does not stop the others. Ship only succeeds for confirmed orders.",
          requestBody: body({
            oneOf: [
              { type: "object", properties: { action: { const: "status" }, ids: { type: "array", items: { type: "integer" } }, status: ref("OrderStatus"), note: { type: "string" } } },
              { type: "object", properties: { action: { const: "ship" }, ids: { type: "array", items: { type: "integer" } }, carrier: { type: "string" } } },
              { type: "object", properties: { action: { const: "delete" }, ids: { type: "array", items: { type: "integer" } } } },
            ],
          }),
          responses: { "200": json({ type: "object", properties: { ok: { type: "integer" }, failed: { type: "integer" }, results: { type: "array", items: { type: "object", properties: { id: { type: "integer" }, ok: { type: "boolean" }, error: { type: "string" } } } } } }) },
        },
      },
      "/admin/orders/{id}": {
        get: { tags: ["Admin: Orders"], ...admin, summary: "Order detail with items, history and previous orders by phone", parameters: [idParam()], responses: { "200": json(ref("OrderDetail")), ...errors } },
        patch: { tags: ["Admin: Orders"], ...admin, summary: "Edit an order", parameters: [idParam()], requestBody: body(ref("OrderPatch")), responses: { "200": json({}), "409": { description: "Order locked (already shipped)" }, ...errors } },
        delete: { tags: ["Admin: Orders"], ...admin, summary: "Delete an order (not once shipped)", parameters: [idParam()], responses: { "200": json({}), ...errors } },
      },
      "/admin/orders/{id}/status": {
        post: {
          tags: ["Admin: Orders"], ...admin, summary: "Change status",
          description:
            "Allowed moves: pending → confirmed / callback / cancelled / spam; callback → confirmed / callback / cancelled / spam / pending; confirmed → cancelled / pending / callback; shipped → in_transit / delivered / returned / failed; in_transit → delivered / returned / failed. `shipped` is only reachable through /ship. Confirming takes stock; cancelling or returning gives it back.",
          parameters: [idParam()],
          requestBody: body({ type: "object", required: ["status"], properties: { status: ref("OrderStatus"), note: { type: "string" } } }),
          responses: { "200": json({}), "409": { description: "invalid_transition or not enough stock", content: { "application/json": { schema: ref("Error") } } }, ...errors },
        },
      },
      "/admin/orders/{id}/ship": {
        post: {
          tags: ["Admin: Orders"], ...admin, summary: "Send a confirmed order to a shipping company",
          parameters: [idParam()],
          requestBody: body({ type: "object", required: ["carrier"], properties: { carrier: { type: "string", examples: ["yalidine", "zr_express", "dhd"] }, trackingNumber: { type: "string" } } }),
          responses: { "200": json({}), "409": { description: "not_confirmed", content: { "application/json": { schema: ref("Error") } } }, ...errors },
        },
      },
      "/admin/abandoned-carts": { get: { tags: ["Admin: Abandoned carts"], ...admin, summary: "Carts left for 15+ minutes without an order", parameters: [q("includeContacted", "boolean"), q("page", "integer"), q("limit", "integer")], responses: { "200": json(paged("AbandonedCart")) } } },
      "/admin/abandoned-carts/{id}": {
        patch: { tags: ["Admin: Abandoned carts"], ...admin, summary: "Mark as contacted", parameters: [idParam()], requestBody: body({ type: "object", properties: { contacted: { type: "boolean" } } }), responses: { "200": json({}) } },
        delete: { tags: ["Admin: Abandoned carts"], ...admin, summary: "Delete", parameters: [idParam()], responses: { "200": json({}) } },
      },
      "/admin/abandoned-carts/{id}/convert": { post: { tags: ["Admin: Abandoned carts"], ...admin, summary: "Convert to a pending order", parameters: [idParam()], responses: { "201": json({}) } } },

      "/admin/products": {
        get: { tags: ["Admin: Products"], ...admin, summary: "List products (all, including hidden)", parameters: [q("q", "string"), q("categoryId", "integer"), q("lowStock", "boolean", "Stock ≤ 5"), q("page", "integer"), q("limit", "integer")], responses: { "200": json(paged("AdminProduct")) } },
        post: { tags: ["Admin: Products"], ...admin, summary: "Create product", requestBody: body(ref("ProductInput")), responses: { "201": json(ref("AdminProduct")), ...errors } },
      },
      "/admin/products/{id}": {
        get: { tags: ["Admin: Products"], ...admin, summary: "Get product", parameters: [idParam()], responses: { "200": json(ref("AdminProduct")), ...errors } },
        patch: { tags: ["Admin: Products"], ...admin, summary: "Update product (partial)", parameters: [idParam()], requestBody: body(ref("ProductInput")), responses: { "200": json(ref("AdminProduct")), ...errors } },
        delete: { tags: ["Admin: Products"], ...admin, summary: "Delete product", parameters: [idParam()], responses: { "200": json({}) } },
      },
      "/admin/products/{id}/stock": { post: { tags: ["Admin: Products"], ...admin, summary: "Set or adjust stock", parameters: [idParam()], requestBody: body({ type: "object", properties: { set: { type: "integer" }, delta: { type: "integer" } } }), responses: { "200": json({ type: "object", properties: { id: { type: "integer" }, stock: { type: "integer" } } }) } } },
      "/admin/uploads": {
        post: {
          tags: ["Admin: Products"], ...admin, summary: "Upload images",
          requestBody: { content: { "multipart/form-data": { schema: { type: "object", properties: { file: { type: "array", items: { type: "string", format: "binary" } } } } } } },
          responses: { "201": json({ type: "object", properties: { items: { type: "array", items: { type: "object", properties: { url: { type: "string" } } } } } }) },
        },
      },
      "/admin/categories": {
        get: { tags: ["Admin: Categories"], ...admin, summary: "List categories", responses: { "200": json({}) } },
        post: { tags: ["Admin: Categories"], ...admin, summary: "Create category", requestBody: body({ type: "object", required: ["name"], properties: { name: { type: "string" }, slug: { type: "string" }, image: { type: ["string", "null"] }, sort: { type: "integer" }, active: { type: "boolean" } } }), responses: { "201": json({}) } },
      },
      "/admin/categories/{id}": {
        patch: { tags: ["Admin: Categories"], ...admin, summary: "Update category", parameters: [idParam()], responses: { "200": json({}) } },
        delete: { tags: ["Admin: Categories"], ...admin, summary: "Delete category", parameters: [idParam()], responses: { "200": json({}) } },
      },
      "/admin/banners": {
        get: { tags: ["Admin: Banners"], ...admin, summary: "List banners", responses: { "200": json({}) } },
        post: { tags: ["Admin: Banners"], ...admin, summary: "Create banner", requestBody: body({ type: "object", required: ["image"], properties: { title: { type: "string" }, image: { type: "string" }, mobileImage: { type: "string" }, link: { type: "string" }, sort: { type: "integer" }, active: { type: "boolean" } } }), responses: { "201": json({}) } },
      },
      "/admin/banners/{id}": {
        patch: { tags: ["Admin: Banners"], ...admin, summary: "Update banner", parameters: [idParam()], responses: { "200": json({}) } },
        delete: { tags: ["Admin: Banners"], ...admin, summary: "Delete banner", parameters: [idParam()], responses: { "200": json({}) } },
      },
      "/admin/landing-pages": {
        get: { tags: ["Admin: Landing pages"], ...admin, summary: "List landing pages with order counts", responses: { "200": json({}) } },
        post: { tags: ["Admin: Landing pages"], ...admin, summary: "Create landing page", requestBody: body(ref("LandingPageInput")), responses: { "201": json({}) } },
      },
      "/admin/landing-pages/{id}": {
        get: { tags: ["Admin: Landing pages"], ...admin, summary: "Get landing page", parameters: [idParam()], responses: { "200": json({}) } },
        patch: { tags: ["Admin: Landing pages"], ...admin, summary: "Update landing page", parameters: [idParam()], requestBody: body(ref("LandingPageInput")), responses: { "200": json({}) } },
        delete: { tags: ["Admin: Landing pages"], ...admin, summary: "Delete landing page", parameters: [idParam()], responses: { "200": json({}) } },
      },
      "/admin/shipping/wilayas": {
        get: { tags: ["Admin: Shipping"], ...admin, summary: "All wilayas with prices (including disabled)", responses: { "200": json({}) } },
        patch: {
          tags: ["Admin: Shipping"], ...admin, summary: "Bulk update wilaya prices",
          requestBody: body({ type: "object", properties: { items: { type: "array", items: { type: "object", required: ["code"], properties: { code: { type: "integer" }, homePrice: { type: "integer" }, deskPrice: { type: "integer" }, deskAvailable: { type: "boolean" }, active: { type: "boolean" } } } } } }),
          responses: { "200": json({}) },
        },
      },
      "/admin/shipping/wilayas/{code}": {
        get: { tags: ["Admin: Shipping"], ...admin, summary: "Communes of a wilaya (including disabled)", parameters: [idParam("code")], responses: { "200": json({}) } },
        patch: { tags: ["Admin: Shipping"], ...admin, summary: "Update one wilaya", parameters: [idParam("code")], responses: { "200": json({}) } },
      },
      "/admin/shipping/communes/{id}": { patch: { tags: ["Admin: Shipping"], ...admin, summary: "Commune override (homePrice null = wilaya price) or disable", parameters: [idParam()], requestBody: body({ type: "object", properties: { homePrice: { type: ["integer", "null"] }, active: { type: "boolean" } } }), responses: { "200": json({}) } } },
      "/admin/stats": {
        get: {
          tags: ["Admin: Stats"], ...admin, summary: "Sales analytics", description: "Totals, confirmation and delivery rates, daily series, top products and wilayas, abandoned carts. Defaults to the last 30 days.",
          parameters: [q("from", "string", "ISO date"), q("to", "string", "ISO date")], responses: { "200": json({}) },
        },
      },
      "/admin/settings": {
        get: { tags: ["Admin: Settings"], ...admin, summary: "Store settings", responses: { "200": json(ref("Settings")) } },
        patch: { tags: ["Admin: Settings"], ...admin, summary: "Update store settings (partial)", requestBody: body(ref("Settings")), responses: { "200": json(ref("Settings")) } },
      },
      "/admin/integrations": {
        get: { tags: ["Admin: Integrations"], ...admin, summary: "Shipping companies, pixels, Google Sheets and Telegram settings", description: "Secrets (API tokens, bot token) are returned masked.", responses: { "200": json({}) } },
        patch: {
          tags: ["Admin: Integrations"], ...admin, summary: "Update integrations (partial, deep-merged)",
          description: 'Example: {"carriers":{"dhd":{"enabled":true,"token":"..."}}} or {"pixels":{"metaPixelId":"123"}}. Masked values sent back are ignored.',
          requestBody: body({ type: "object" }), responses: { "200": json({}) },
        },
      },
      "/admin/integrations/test": {
        post: { tags: ["Admin: Integrations"], ...admin, summary: "Test saved credentials", requestBody: body({ type: "object", properties: { target: { type: "string", enum: ["dhd", "zr_express", "yalidine", "telegram", "sheets"] } }, required: ["target"] }), responses: { "200": json({ type: "object", properties: { ok: { type: "boolean" } } }) } },
      },
      "/admin/integrations/telegram": {
        get: { tags: ["Admin: Integrations"], ...admin, summary: "Connected Telegram bot", responses: { "200": json({}) } },
        post: { tags: ["Admin: Integrations"], ...admin, summary: "Detect and save the chat ID from the last message sent to the bot", responses: { "200": json({}) } },
      },
      "/admin/integrations/sheets-script": {
        get: { tags: ["Admin: Integrations"], ...admin, summary: "Google Apps Script to paste into the target spreadsheet", responses: { "200": json({}) } },
      },
      "/admin/orders/{id}/carrier": {
        post: { tags: ["Admin: Orders"], ...admin, summary: "Act on the parcel at DHD (ECOTRACK)", description: "validate = send to pickup, return = ask for return, delete = cancel the parcel (before pickup) and move the order back to confirmed, history = status timeline.", requestBody: body({ type: "object", properties: { action: { type: "string", enum: ["validate", "return", "delete", "history"] } }, required: ["action"] }), responses: { "200": json({}) } },
      },
      "/admin/orders/{id}/label": {
        get: { tags: ["Admin: Orders"], ...admin, summary: "Shipping label PDF (DHD / ECOTRACK)", responses: { "200": { description: "PDF" } } },
      },
      "/admin/orders/{id}/block": {
        post: { tags: ["Admin: Protection"], ...admin, summary: "Blacklist the phone and/or IP of an order", requestBody: body({ type: "object", properties: { phone: { type: "boolean" }, ip: { type: "boolean" }, reason: { type: "string" } } }), responses: { "200": json({}) } },
      },
      "/admin/blacklist": {
        get: { tags: ["Admin: Protection"], ...admin, summary: "Blocked phones and IPs", parameters: [{ name: "kind", in: "query", schema: { type: "string", enum: ["phone", "ip"] } }, { name: "q", in: "query", schema: { type: "string" } }], responses: { "200": json({}) } },
        post: { tags: ["Admin: Protection"], ...admin, summary: "Block a phone or IP", requestBody: body({ type: "object", properties: { kind: { type: "string", enum: ["phone", "ip"] }, value: { type: "string" }, reason: { type: "string" } }, required: ["kind", "value"] }), responses: { "201": json({}) } },
      },
      "/admin/blacklist/{id}": {
        delete: { tags: ["Admin: Protection"], ...admin, summary: "Unblock", responses: { "200": json({}) } },
      },
      "/admin/landing-pages/ai": {
        post: { tags: ["Admin: Catalog"], ...admin, summary: "Write a landing page draft in Algerian Arabic with AI (not saved)", description: "Needs GEMINI_API_KEY (Google Gemini). Returns {title, slug, productId, headline, content, visuals}. content is ready for POST /admin/landing-pages; visuals are 4 poster briefs for /admin/landing-pages/ai/image.", requestBody: body({ type: "object", properties: { productId: { type: "integer" }, angle: { type: "string", enum: ["benefits", "problem", "offer", "gift", "premium"] }, notes: { type: "string" }, reviews: { type: "boolean" } }, required: ["productId"] }), responses: { "200": json({}) } },
      },
      "/admin/landing-pages/ai/image": {
        post: { tags: ["Admin: Catalog"], ...admin, summary: "Design one vertical 9:16 poster of the product with Gemini's image model", description: "Uses the product photos as reference so the product looks like the real one. Model gemini-3.1-flash-image (override with GEMINI_IMAGE_MODEL); image generation needs billing enabled on the Gemini key. Returns {url} of the saved image.", requestBody: body({ type: "object", properties: { productId: { type: "integer" }, visual: { type: "object", properties: { role: { type: "string", enum: ["hero", "benefit", "detail", "offer"] }, scene: { type: "string" }, overlay: { type: "string" } }, required: ["role", "scene"] }, withText: { type: "boolean" }, color: { type: "string" } }, required: ["productId", "visual"] }), responses: { "200": json({ type: "object", properties: { url: { type: "string" } } }) } },
      },
      "/admin/push": {
        get: { tags: ["Admin: Notifications"], ...admin, summary: "VAPID public key for Web Push, and how many devices this admin subscribed", responses: { "200": json({ type: "object", properties: { publicKey: { type: "string" }, devices: { type: "integer" } } }) } },
      },
      "/admin/push/subscription": {
        post: { tags: ["Admin: Notifications"], ...admin, summary: "Subscribe this device to new-order notifications", requestBody: body({ type: "object", properties: { endpoint: { type: "string" }, keys: { type: "object", properties: { p256dh: { type: "string" }, auth: { type: "string" } } } }, required: ["endpoint", "keys"] }), responses: { "201": json({}) } },
        delete: { tags: ["Admin: Notifications"], ...admin, summary: "Unsubscribe a device", requestBody: body({ type: "object", properties: { endpoint: { type: "string" } }, required: ["endpoint"] }), responses: { "200": json({}) } },
      },
      "/admin/push/test": {
        post: { tags: ["Admin: Notifications"], ...admin, summary: "Send a test notification to this admin's devices", responses: { "200": json({ type: "object", properties: { sent: { type: "integer" }, failed: { type: "integer" } } }) } },
      },
      "/admin/orders/latest": {
        get: { tags: ["Admin: Orders"], ...admin, summary: "Newest order id (the open admin app polls it to ring for new orders)", responses: { "200": json({ type: "object", properties: { id: { type: "integer" }, total: { type: "integer" }, customerName: { type: "string" } } }) } },
      },
      "/admin/pixels/test": {
        post: { tags: ["Admin: Integrations"], ...admin, summary: "Send a server-side test event to the pixels of a product / landing page (or the store-wide ones)", requestBody: body({ type: "object", properties: { productId: { type: "integer" }, landingPageId: { type: "integer" } } }), responses: { "200": json({}) } },
      },
      "/events": {
        post: { tags: ["Storefront"], summary: "Server-side copy of a browser pixel event", description: "PageView, ViewContent or InitiateCheckout, sent to the Meta Conversions API and TikTok Events API of the product's pixel with the same eventId (deduplication). Purchase is sent by the server when an order is placed.", requestBody: body({ type: "object", properties: { event: { type: "string" }, eventId: { type: "string" }, productId: { type: "integer" }, landingPageId: { type: "integer" }, value: { type: "number" } }, required: ["event", "eventId"] }), responses: { "200": json({}) } },
      },
      "/admin/shipments/sync": {
        post: {
          tags: ["Admin: Orders"], ...admin, summary: "Sync shipment statuses now",
          description: "Reads the latest status of every shipped/in-transit order from the connected shipping companies and moves orders to in_transit, delivered, returned or failed. Also runs automatically (Vercel Cron daily, and at most every 15 minutes while the orders list is used).",
          responses: { "200": json({ type: "object", properties: { checked: { type: "integer" }, updated: { type: "integer" }, errors: { type: "array", items: { type: "string" } } } }) },
        },
      },
    },
  };
}
