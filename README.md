# DZ COD Store

Arabic (RTL) single-store ecommerce for Algeria: cash on delivery, DZD, shipping priced per wilaya and baladiya, no customer accounts. One Next.js app holds the storefront, the admin panel, and a versioned REST API (`/api/v1`) for the mobile app and future projects.

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind CSS 4, Cairo font
- PostgreSQL + Drizzle ORM
- REST API with Zod validation, OpenAPI 3.1 spec, interactive docs at `/docs`
- Admin auth: JWT (cookie for the panel, Bearer token or `sk_` API key for clients)

## Run locally

```bash
cp .env.example .env.local   # set DATABASE_URL, AUTH_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
npm install
npx drizzle-kit migrate       # create tables (uses DATABASE_URL from your shell env)
npm run db:seed               # 58 wilayas + 1,541 baladiyas, first admin, default settings
npm run db:seed -- --demo     # optional sample category, product and banner
npm run dev
```

- Store: http://localhost:3000
- Admin: http://localhost:3000/admin
- API docs: http://localhost:3000/docs ([docs/API.md](docs/API.md) for a written guide)

## Deploy (Vercel + Supabase or Neon)

1. Create a Postgres database (Supabase or Neon) and copy its connection string.
2. Import this repo in Vercel and set the env vars from `.env.example`. For image uploads on Vercel, set the `S3_*` vars (Cloudflare R2 or Supabase Storage); without them uploads go to `public/uploads`, which only works on a server with a disk (VPS).
3. Set the build command to `npm run build:vercel`: it runs migrations and the (idempotent) seed before `next build`. With the Vercel Supabase integration connected, `POSTGRES_URL` is picked up automatically, no `DATABASE_URL` needed.

## Project layout

```
src/
  app/
    (store)/         storefront: home, /c/[slug], /products/[slug]
    lp/[slug]/       distraction-free landing pages
    thank-you/
    admin/           admin panel (login + (panel) pages)
    api/v1/          REST API route handlers (thin)
    docs/            interactive API reference
  server/
    services/        business logic shared by the API and pages (orders, catalog, locations, stats...)
    http.ts          route wrapper: auth, JSON, error format, CORS
    auth.ts          JWT sessions and API keys
  components/        store and admin UI
  db/schema.ts       database schema
  data/algeria.json  wilayas and baladiyas
  lib/               formatting, statuses and transitions, OpenAPI spec
```

## Order flow

`pending → confirmed → shipped → in_transit → delivered` (plus `callback`, `cancelled`, `spam`, `returned`, `failed`). An order can only go to a shipping company once it is confirmed; this is enforced in the service layer, so it holds for the admin panel, the API and the future mobile app alike. Stock is taken on confirmation and returned on cancellation or return.

## Roadmap

- **Phase 2:** Yalidine, ZR Express and DHD integrations (create parcels, labels, status sync), Meta and TikTok pixels with server-side events, Google Sheets sync, bulk product import/export, deeper analytics.
- **Phase 3:** AI landing page builder, mobile app on top of this API.
