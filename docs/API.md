# Store API v1

The store, the admin panel and any future client (mobile app, another site, n8n, a script) all use the same REST API.

- **Base URL:** `https://<your-domain>/api/v1`
- **Interactive reference:** `https://<your-domain>/docs` (try every endpoint in the browser)
- **OpenAPI 3.1 spec:** `https://<your-domain>/api/v1/openapi.json` (import into Postman, Insomnia, or generate a typed client)

## Conventions

| Topic | Rule |
|---|---|
| Format | JSON in and out (`Content-Type: application/json`), except uploads (multipart) and CSV export |
| Money | Integer dinars (DZD). `3900` means 3 900 DA |
| Dates | ISO 8601 UTC strings |
| Phones | Algerian mobile `05/06/07` + 8 digits. `+213`, spaces and Arabic digits are accepted and normalised |
| Lists | `{ "items": [...], "page": 1, "limit": 50, "total": 123 }` |
| Errors | `{ "error": { "code": "validation_error", "message": "...", "details": [...] } }`, messages in Arabic |
| CORS | `*` on every `/api/*` route, so apps and other sites can call it |

Common error codes: `validation_error` (422), `unauthorized` (401), `not_found` (404), `not_confirmed` (409), `invalid_transition` (409), `conflict` (409), `rate_limited` (429).

## Authentication

Public endpoints need nothing. Every `/admin/*` endpoint needs a Bearer token:

```bash
# 1) Log in (token valid 30 days)
curl -X POST https://shop.example/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"..."}'
# -> { "token": "eyJ...", "admin": { "id": 1, "email": "...", "name": "..." } }

# 2) Use it
curl https://shop.example/api/v1/admin/orders?status=pending \
  -H 'Authorization: Bearer eyJ...'
```

For servers and integrations, create a long-lived key in **Admin → Settings → API keys**. It starts with `sk_`, is shown once, and is used the same way: `Authorization: Bearer sk_...`. Revoke it from the same page.

## Public endpoints

| Method | Path | What it does |
|---|---|---|
| GET | `/health` | Health check (also checks the database) |
| GET | `/store` | Store name, logo, phone, colours, checkout options (`askCommune`, `allowDesk`) |
| GET | `/categories` | Active categories |
| GET | `/categories/{slug}` | A category and its products (paged) |
| GET | `/products?category=&featured=&q=&page=&limit=` | Products |
| GET | `/products/{slug}` | One product, with `offers`, `images`, `contentImages`, `inStock` |
| GET | `/banners` | Homepage banners |
| GET | `/landing-pages/{slug}` | Landing page with its product and page-specific offers |
| GET | `/locations/wilayas` | 58 wilayas with `homePrice` and `deskPrice` (`null` = no stop desk) |
| GET | `/locations/wilayas/{code}/communes` | Baladiyas of a wilaya (`homePrice` = optional override) |
| POST | `/checkout/quote` | Subtotal, shipping and total for a product, quantity and destination |
| POST | `/checkout/orders` | Place a cash-on-delivery order |
| POST | `/checkout/drafts` | Save a partly filled form for abandoned-cart recovery |

### Placing an order

```bash
curl -X POST https://shop.example/api/v1/checkout/orders \
  -H 'Content-Type: application/json' \
  -d '{
    "productId": 1,
    "quantity": 2,
    "customerName": "أحمد بن علي",
    "phone": "0550123456",
    "wilayaCode": 16,
    "communeId": 522,
    "address": "حي 500 مسكن",
    "deliveryType": "home",
    "source": "facebook"
  }'
# 201 -> { "orderId": 42, "total": 7400, "duplicate": false }
```

- Prices and shipping are always recalculated on the server; the client cannot set them.
- Quantity offers: if a product has an offer for exactly that quantity, the offer price is used; otherwise `price × quantity`.
- The same phone ordering the same product within 30 minutes gets the first order back with `"duplicate": true`.
- Limited to 10 orders per IP per 10 minutes.

### Abandoned carts

While the visitor fills the form, call `/checkout/drafts` with a random `token` (keep it for the session) once the phone is valid. Send the same token as `draftToken` when placing the order, and the cart is marked as recovered. Carts with no order after 15 minutes appear in **Admin → Abandoned carts** and at `GET /admin/abandoned-carts`.

## Admin endpoints

### Orders

| Method | Path | What it does |
|---|---|---|
| GET | `/admin/orders` | List. Filters: `status`, `q` (name, phone, `#id`, tracking), `wilayaCode`, `productId`, `from`, `to`, `page`, `limit` |
| GET | `/admin/orders/counts` | Count per status for the tabs (same filters) |
| POST | `/admin/orders` | Create an order by hand (phone or WhatsApp orders) |
| GET | `/admin/orders/{id}` | Detail: items, status history, previous orders from the same phone |
| PATCH | `/admin/orders/{id}` | Edit customer, address, delivery type, items, shipping cost, discount, note |
| DELETE | `/admin/orders/{id}` | Delete (not allowed once at the shipping company) |
| POST | `/admin/orders/{id}/status` | Change status: `{ "status": "confirmed", "note": "..." }` |
| POST | `/admin/orders/{id}/ship` | Send to a shipping company: `{ "carrier": "yalidine", "trackingNumber": "..." }` |
| POST | `/admin/orders/bulk` | `{ "action": "status" \| "ship" \| "delete", "ids": [...], ... }` |
| GET | `/admin/orders/export` | CSV export (Excel friendly), same filters plus `ids=1,2,3` |

**Statuses:** `pending` قيد الانتظار, `callback` إعادة الاتصال, `confirmed` مؤكد, `cancelled` ملغى, `spam` غير مرغوب فيه, `shipped` تم الإنشاء, `in_transit` قيد الانتقال, `delivered` تم التوصيل, `returned` مسترجع, `failed` فشل.

**Rules enforced by the API:**

1. **An order must be `confirmed` before it can be shipped.** `/ship` on any other status returns `409 not_confirmed`. `shipped` cannot be set through `/status`.
2. Only sensible moves are allowed (for example `pending → confirmed`, `confirmed → shipped`, `shipped → delivered`). Anything else returns `409 invalid_transition`.
3. Confirming an order takes its items out of stock. Cancelling, moving back to pending, or a return puts them back. Confirming fails with `409` if stock is too low.
4. Once shipped, an order is locked; only its internal note can change.
5. Every change is written to the order history with the admin's name.

### Catalog

| Method | Path |
|---|---|
| GET, POST | `/admin/products` (`?q=&categoryId=&lowStock=true`) |
| GET, PATCH, DELETE | `/admin/products/{id}` |
| POST | `/admin/products/{id}/stock` with `{ "set": 40 }` or `{ "delta": -2 }` |
| POST | `/admin/uploads` (multipart, one or more `file` fields) returns `{ "items": [{ "url": "..." }] }` |
| GET, POST | `/admin/categories` |
| PATCH, DELETE | `/admin/categories/{id}` |
| GET, POST | `/admin/banners` |
| PATCH, DELETE | `/admin/banners/{id}` |
| GET, POST | `/admin/landing-pages` |
| GET, PATCH, DELETE | `/admin/landing-pages/{id}` |

### Shipping prices

| Method | Path | What it does |
|---|---|---|
| GET | `/admin/shipping/wilayas` | All wilayas with prices, including disabled |
| PATCH | `/admin/shipping/wilayas` | Bulk: `{ "items": [{ "code": 16, "homePrice": 400, "deskPrice": 300 }] }` |
| GET | `/admin/shipping/wilayas/{code}` | Communes of a wilaya, including disabled |
| PATCH | `/admin/shipping/wilayas/{code}` | One wilaya: `homePrice`, `deskPrice`, `deskAvailable`, `active` |
| PATCH | `/admin/shipping/communes/{id}` | `{ "homePrice": 600 }` override, `null` to use the wilaya price, or `{ "active": false }` |

### Other

| Method | Path | What it does |
|---|---|---|
| GET | `/admin/stats?from=&to=` | Orders, confirmation and delivery rates, revenue, daily series, top products and wilayas |
| GET, DELETE, PATCH | `/admin/abandoned-carts`, `/admin/abandoned-carts/{id}` | List, delete, mark contacted |
| POST | `/admin/abandoned-carts/{id}/convert` | Turn a cart into a pending order |
| GET, PATCH | `/admin/settings` | Store settings |
| GET, POST, DELETE | `/admin/api-tokens`, `/admin/api-tokens/{id}` | API keys |
| GET | `/auth/me` | Who am I |
| POST | `/auth/password` | Change password |

## Versioning

Everything lives under `/api/v1`. Breaking changes will go to `/api/v2` while `v1` keeps working, so the mobile app and other projects never break on a deploy.

## Integrations (phase 2)

All admin-only (Bearer token or `sk_` API key).

| Method | Path | What it does |
| --- | --- | --- |
| GET / PATCH | `/api/v1/admin/integrations` | Shipping companies (DHD/ECOTRACK, ZR Express/Procolis, Yalidine), pixels (Meta, TikTok, GA4), Google Sheets and Telegram settings. Secrets are returned masked; PATCH is a deep merge and ignores masked values. |
| POST | `/api/v1/admin/integrations/test` | `{"target":"dhd"\|"zr_express"\|"yalidine"\|"telegram"\|"sheets"}` checks the saved credentials. |
| GET / POST | `/api/v1/admin/integrations/telegram` | GET returns the connected bot; POST detects the chat ID from the last message sent to the bot and enables notifications. |
| GET | `/api/v1/admin/integrations/sheets-script` | Apps Script to paste in the spreadsheet (Extensions → Apps Script → deploy as Web app, access: Anyone). |
| POST | `/api/v1/admin/shipments/sync` | Pull the latest statuses from the shipping companies now. |
| GET | `/api/v1/cron/sync-shipments` | Same, for Vercel Cron (`Authorization: Bearer $CRON_SECRET`). |

**Shipping:** `POST /admin/orders/{id}/ship` with `{"carrier":"dhd"}` (or `zr_express`, `yalidine`) and no `trackingNumber` creates the parcel through the company's API when it is connected, and saves the tracking number. Passing a `trackingNumber` records it manually.

**Tracking:** shipped orders are checked daily by cron and at most every 15 minutes while the orders list is open. Raw carrier wording is stored in `carrierStatus`; orders move to `in_transit`, `delivered`, `returned` or `failed`.

**Notifications:** every new order is sent to Telegram and appended to Google Sheets (status changes update the same row).

## Phase 3

### DHD (ECOTRACK)
DHD runs on the ECOTRACK public API (`https://dhd.ecotrack.dz/api/v1`, Bearer token, 50 requests/minute).
- Test: `GET /validate/token?api_token=` then an authenticated `GET /get/wilayas`. A token without "public API access" gets a clear message.
- Ship: `POST /create/order` (commune name matched against `GET /get/communes`), then `POST /valid/order?ask_collection=1` when auto-validate is on.
- `POST /api/v1/admin/orders/{id}/carrier` `{"action":"validate"|"return"|"delete"|"history"}`, `GET /api/v1/admin/orders/{id}/label` (PDF).
- Another ECOTRACK company works by changing the platform address in Admin → Shipping companies.

### Pixels per product / landing page
`products.pixels` and `landing_pages.pixels`: `{metaPixelId, metaToken, metaTestCode, tiktokPixelId, tiktokToken, tiktokTestCode}`.
Precedence: landing page → product → store-wide, separately for Meta and TikTok. Tokens are never sent to the browser.
Server-side events: `POST /api/v1/events` (PageView, ViewContent, InitiateCheckout) and Purchase from checkout, with the same event ID as the browser event. Purchase is skipped server-side when the order risk score is 60 or more.

### Fake order protection
- `GET/POST /api/v1/admin/blacklist`, `DELETE /api/v1/admin/blacklist/{id}`, `POST /api/v1/admin/orders/{id}/block`.
- Checkout refuses blacklisted phones/IPs and orders over the daily limits (`403 blocked|phone_limit|ip_limit|high_risk`).
- Each order gets `riskScore` (0–100) and `riskReasons`. Rules live in `PATCH /admin/integrations` `{"fraud":{...}}`.
- Checkout accepts `website` (honeypot, must be empty) and `elapsedMs`.

### AI landing pages
`POST /api/v1/admin/landing-pages/ai` writes a draft in Algerian Arabic with Google Gemini (`gemini-3.8-flash`, override with `GEMINI_MODEL`). Needs `GEMINI_API_KEY` (free key: https://aistudio.google.com/apikey).

The draft includes `visuals`: 4 poster briefs (hero, benefit, detail, offer). `POST /api/v1/admin/landing-pages/ai/image` `{"productId":1,"visual":{...},"withText":true}` turns one brief into a vertical 9:16 Canva-style poster of the real product (its photos are sent as reference) and returns `{url}`. Model `gemini-3.1-flash-image`, override with `GEMINI_IMAGE_MODEL`. Image generation needs billing enabled on the Gemini key's Google Cloud project.

### Stop desk communes (DHD)
`GET /api/v1/locations/wilayas/{code}/communes` adds `desk: true|false` to each commune when DHD is connected, from ECOTRACK `get/communes` (`has_stop_desk`), cached 6 hours. The checkout lists only `desk: true` communes for stop desk delivery and hides stop desk in wilayas where DHD has none. Without DHD, `desk` is left out and every commune is shown.

### Admin phone app and new-order alerts
The admin is installable as a home screen app ("طلباتي"): `public/admin.webmanifest`, service worker `public/admin-sw.js` (scope `/admin/`). On iPhone, open the admin in Safari, Share, Add to Home Screen (iOS 16.4+), then tap the bell to turn on notifications.

- `GET /api/v1/admin/push` returns the VAPID public key (generated on first use, stored in settings) and this admin's device count.
- `POST /api/v1/admin/push/subscription` saves `PushSubscription.toJSON()`; `DELETE` with `{"endpoint"}` removes it.
- `POST /api/v1/admin/push/test` sends a test banner to this admin's devices.
- `GET /api/v1/admin/orders/latest` returns the newest order id; the open app polls it every 15 s and plays a cash register sound for new orders.

Every new checkout order sends a push to all subscribed devices (dead subscriptions are removed). iOS plays its default notification sound for web push; the cash register sound plays while the app is open. Optional `PUSH_CONTACT` (mailto: or https:) overrides the VAPID contact.
