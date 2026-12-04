/**
 * Seed: wilayas + baladiyas, the first admin, default settings, and (with --demo) sample products.
 * Run: npm run db:seed   (or npm run db:seed -- --demo)
 */
import { sql } from "drizzle-orm";
import data from "../src/data/algeria.json";
import prices from "../src/data/shipping-prices.json";
import { db, t } from "../src/db";
import { createAdmin } from "../src/server/services/admins";
import { updateSettings } from "../src/server/services/settings";

// Delivery prices (home / stop desk) taken from the ECOTRACK tariff sheet.
// Wilayas missing from the sheet start disabled; a desk price of 0 means no stop desk.
const PRICES = new Map(prices.map((p) => [p.code, p]));

function defaults(code: number) {
  const p = PRICES.get(code);
  if (!p) return { homePrice: 0, deskPrice: 0, deskAvailable: false, active: false };
  return { homePrice: p.home, deskPrice: p.desk, deskAvailable: p.desk > 0, active: true };
}

async function main() {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(t.wilayas);
  if (n === 0) {
    await db.insert(t.wilayas).values(data.wilayas.map((w) => ({ code: w.code, nameAr: w.ar, nameFr: w.fr, ...defaults(w.code) })));
    for (let i = 0; i < data.communes.length; i += 500) {
      await db.insert(t.communes).values(data.communes.slice(i, i + 500).map((c) => ({ wilayaCode: c.w, nameAr: c.ar, nameFr: c.fr })));
    }
    console.log(`Loaded ${data.wilayas.length} wilayas and ${data.communes.length} communes`);
  }

  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    const a = await createAdmin(email, "المدير", password);
    console.log(a ? `Created admin ${email}` : `Admin ${email} already exists`);
  }

  await updateSettings({});

  if (process.argv.includes("--demo")) {
    const [cat] = await db
      .insert(t.categories)
      .values([
        { name: "كتب تعليمية للأطفال", slug: "kids-books", sort: 1 },
        { name: "كتب قرآنية", slug: "quran-books", sort: 2 },
      ])
      .onConflictDoNothing()
      .returning();
    if (cat) {
      await db.insert(t.products).values({
        name: "باك ماجيك بوك التعليمي الشامل",
        slug: "magic-book-pack",
        categoryId: cat.id,
        shortDescription: "4 كتب عربية + 4 كتب إنجليزية + كتاب مائي + لوحة إلكترونية",
        description: "كتب محفورة لتعليم الكتابة وتحسين الخط بطريقة سهلة وممتعة. الحبر يختفي بعد 5 إلى 10 دقائق ويمكن إعادة الاستخدام مرات عديدة.",
        price: 3900,
        comparePrice: 5500,
        stock: 100,
        images: ["/demo/magic-1.webp", "/demo/magic-2.webp"],
        contentImages: ["/demo/magic-1.webp", "/demo/magic-2.webp", "/demo/magic-3.webp", "/demo/magic-4.webp"],
        offers: [
          { qty: 1, price: 3900, label: "باك واحد" },
          { qty: 2, price: 7000, label: "باكين (وفر 800 د.ج)" },
        ],
        featured: true,
      });
      await db.insert(t.banners).values({ title: "الباك التعليمي الشامل", image: "/demo/magic-1.webp", link: "/products/magic-book-pack", sort: 1 });
      console.log("Inserted demo data");
    }
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
