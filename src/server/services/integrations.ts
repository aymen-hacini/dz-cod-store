import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";

/**
 * Admin-only integration settings (API keys, pixels, Sheets, Telegram).
 * Stored under their own settings key so they never reach the public /store endpoint.
 */
const str = z.string().trim().max(500).default("");

export const integrationsSchema = z.object({
  carriers: z
    .object({
      dhd: z
        .object({ enabled: z.boolean().default(false), token: str, domain: z.string().trim().max(100).default("dhd.ecotrack.dz"), autoValidate: z.boolean().default(true) })
        .default({ enabled: false, token: "", domain: "dhd.ecotrack.dz", autoValidate: true }),
      zr_express: z.object({ enabled: z.boolean().default(false), token: str, key: str }).default({ enabled: false, token: "", key: "" }),
      yalidine: z
        .object({ enabled: z.boolean().default(false), apiId: str, apiToken: str, fromWilaya: z.number().int().min(1).max(58).default(16) })
        .default({ enabled: false, apiId: "", apiToken: "", fromWilaya: 16 }),
    })
    .default({
      dhd: { enabled: false, token: "", domain: "dhd.ecotrack.dz", autoValidate: true },
      zr_express: { enabled: false, token: "", key: "" },
      yalidine: { enabled: false, apiId: "", apiToken: "", fromWilaya: 16 },
    }),
  pixels: z
    .object({
      metaPixelId: z.string().trim().regex(/^\d*$/, "رقم البكسل أرقام فقط").max(30).default(""),
      tiktokPixelId: z.string().trim().regex(/^[A-Z0-9]*$/i, "معرف غير صالح").max(40).default(""),
      gaId: z.string().trim().regex(/^(G-[A-Z0-9]+)?$/i, "يبدأ بـ G-").max(30).default(""),
      /** Conversions API access token (server-side events) */
      metaToken: z.string().trim().max(600).default(""),
      metaTestCode: z.string().trim().max(40).default(""),
      /** TikTok Events API access token */
      tiktokToken: z.string().trim().max(600).default(""),
      tiktokTestCode: z.string().trim().max(40).default(""),
    })
    .default({ metaPixelId: "", tiktokPixelId: "", gaId: "", metaToken: "", metaTestCode: "", tiktokToken: "", tiktokTestCode: "" }),
  sheets: z
    .object({ enabled: z.boolean().default(false), webhookUrl: z.union([z.literal(""), z.string().url().startsWith("https://script.google.com/")]).default("") })
    .default({ enabled: false, webhookUrl: "" }),
  telegram: z
    .object({ enabled: z.boolean().default(false), botToken: str, chatId: z.string().trim().max(40).default("") })
    .default({ enabled: false, botToken: "", chatId: "" }),
  fraud: z
    .object({
      /** Refuse orders whose risk score reaches this value (0 = never refuse, only flag). */
      blockScore: z.number().int().min(0).max(100).default(0),
      maxOrdersPerIpPerDay: z.number().int().min(0).max(100).default(5),
      maxOrdersPerPhonePerDay: z.number().int().min(0).max(100).default(3),
      /** Add the phone to the blacklist when an order is marked as spam. */
      autoBlacklistSpam: z.boolean().default(true),
      blockedMessage: z.string().trim().max(200).default("تعذر تسجيل طلبك. للمساعدة اتصل بنا مباشرة."),
    })
    .default({ blockScore: 0, maxOrdersPerIpPerDay: 5, maxOrdersPerPhonePerDay: 3, autoBlacklistSpam: true, blockedMessage: "تعذر تسجيل طلبك. للمساعدة اتصل بنا مباشرة." }),
  /** Last time the shipment tracking sync ran (ISO string). */
  lastTrackingSync: z.string().nullable().default(null),
});
export type Integrations = z.infer<typeof integrationsSchema>;

const KEY = "integrations";

export async function getIntegrations(): Promise<Integrations> {
  const [row] = await db.select().from(t.settings).where(eq(t.settings.key, KEY));
  return integrationsSchema.parse(row?.value ?? {});
}

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };

function merge<T>(base: T, patch: unknown): T {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return (patch === undefined ? base : patch) as T;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(patch)) out[k] = v && typeof v === "object" && !Array.isArray(v) ? merge(out[k], v) : v === undefined ? out[k] : v;
  return out as T;
}

export async function updateIntegrations(patch: DeepPartial<Integrations>) {
  const current = await getIntegrations();
  const next = integrationsSchema.parse(merge(current, patch));
  await db.insert(t.settings).values({ key: KEY, value: next }).onConflictDoUpdate({ target: t.settings.key, set: { value: next } });
  return next;
}

const MASK = "••••••••";
const mask = (v: string) => (v ? `${MASK}${v.slice(-4)}` : "");

/** Same settings with secrets masked, for the admin UI. */
export function maskIntegrations(i: Integrations) {
  return {
    ...i,
    carriers: {
      dhd: { ...i.carriers.dhd, token: mask(i.carriers.dhd.token) },
      zr_express: { ...i.carriers.zr_express, token: mask(i.carriers.zr_express.token), key: mask(i.carriers.zr_express.key) },
      yalidine: { ...i.carriers.yalidine, apiToken: mask(i.carriers.yalidine.apiToken) },
    },
    telegram: { ...i.telegram, botToken: mask(i.telegram.botToken) },
    pixels: { ...i.pixels, metaToken: mask(i.pixels.metaToken), tiktokToken: mask(i.pixels.tiktokToken) },
  };
}

/** Drop masked values sent back by the UI so they don't overwrite the real secret. */
export function stripMasked<T>(v: T): T {
  if (typeof v === "string") return (v.startsWith(MASK) ? undefined : v) as T;
  if (v && typeof v === "object" && !Array.isArray(v)) {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, stripMasked(x)]).filter(([, x]) => x !== undefined)) as T;
  }
  return v;
}

/** Public, non-secret values the storefront needs. */
export async function getPublicPixels() {
  try {
    const p = (await getIntegrations()).pixels;
    return { metaPixelId: p.metaPixelId, tiktokPixelId: p.tiktokPixelId, gaId: p.gaId };
  } catch {
    return { metaPixelId: "", tiktokPixelId: "", gaId: "" };
  }
}
