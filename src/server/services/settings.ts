import { z } from "zod";
import { db, t } from "@/db";

export const storeSettingsSchema = z.object({
  storeName: z.string().max(100).default("متجري"),
  tagline: z.string().max(200).nullable().default(null),
  logo: z.string().nullable().default(null),
  phone: z.string().max(30).nullable().default(null),
  whatsapp: z.string().max(30).nullable().default(null),
  facebook: z.string().nullable().default(null),
  instagram: z.string().nullable().default(null),
  tiktok: z.string().nullable().default(null),
  primaryColor: z.string().max(20).default("#2447f5"),
  announcement: z.string().max(200).nullable().default(null),
  thankYouMessage: z.string().max(500).default("شكرا لطلبك! سنتصل بك قريبا لتأكيد الطلب."),
  /** Ask for the baladiya in the checkout form */
  askCommune: z.boolean().default(true),
  /** Offer stop-desk delivery as an option */
  allowDesk: z.boolean().default(true),
});
export type StoreSettings = z.infer<typeof storeSettingsSchema>;

const KEY = "store";

export async function getSettings(): Promise<StoreSettings> {
  const rows = await db.select().from(t.settings);
  const row = rows.find((r) => r.key === KEY);
  return storeSettingsSchema.parse(row?.value ?? {});
}

export async function updateSettings(patch: Partial<StoreSettings>) {
  const current = await getSettings();
  const next = storeSettingsSchema.parse({ ...current, ...patch });
  await db.insert(t.settings).values({ key: KEY, value: next }).onConflictDoUpdate({ target: t.settings.key, set: { value: next } });
  return next;
}
