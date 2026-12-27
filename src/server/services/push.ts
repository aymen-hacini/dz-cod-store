/**
 * Web Push for new-order alerts on the admin's phone (iPhone home screen app on iOS 16.4+,
 * Android and desktop browsers). VAPID keys are generated on first use and kept in settings,
 * so nothing has to be configured in Vercel.
 */
import webpush, { WebPushError } from "web-push";
import { z } from "zod";
import { eq, inArray } from "drizzle-orm";
import { db, t } from "@/db";
import { dzd } from "@/lib/format";
import { orderSnapshot } from "./notify";

const KEY = "vapid";
type Vapid = { publicKey: string; privateKey: string };
let cached: Vapid | null = null;

async function vapid(): Promise<Vapid> {
  if (cached) return cached;
  const [row] = await db.select().from(t.settings).where(eq(t.settings.key, KEY));
  let v = row?.value as Vapid | undefined;
  if (!v?.publicKey || !v?.privateKey) {
    const fresh = webpush.generateVAPIDKeys();
    // Another instance may win the race: keep whichever row is stored.
    await db.insert(t.settings).values({ key: KEY, value: fresh }).onConflictDoNothing();
    const [again] = await db.select().from(t.settings).where(eq(t.settings.key, KEY));
    v = again.value as Vapid;
  }
  cached = v;
  return v;
}

export async function publicKey() {
  return { publicKey: (await vapid()).publicKey };
}

export const subscriptionInput = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(4).max(100) }),
});

export async function subscribe(adminId: number, s: z.infer<typeof subscriptionInput>, userAgent: string | null) {
  const values = { adminId, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, userAgent: userAgent?.slice(0, 300) ?? null };
  await db.insert(t.pushSubscriptions).values(values).onConflictDoUpdate({ target: t.pushSubscriptions.endpoint, set: values });
  return { ok: true };
}

export async function unsubscribe(endpoint: string) {
  await db.delete(t.pushSubscriptions).where(eq(t.pushSubscriptions.endpoint, endpoint));
  return { ok: true };
}

export async function deviceCount(adminId: number) {
  const rows = await db.select({ id: t.pushSubscriptions.id }).from(t.pushSubscriptions).where(eq(t.pushSubscriptions.adminId, adminId));
  return { devices: rows.length };
}

type Payload = { title: string; body: string; url: string; tag?: string; orderId?: number };

/** Send to every subscribed device (or only one admin's). Dead subscriptions are removed. */
export async function pushAll(p: Payload, adminId?: number) {
  const subs = await db
    .select()
    .from(t.pushSubscriptions)
    .where(adminId ? eq(t.pushSubscriptions.adminId, adminId) : undefined);
  if (!subs.length) return { sent: 0, failed: 0 };
  const v = await vapid();
  // Apple requires a mailto: or https: contact for the sender.
  const host = (process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || "localhost").replace(/^https?:\/\//, "");
  const subject = process.env.PUSH_CONTACT || `https://${host}`;
  const dead: number[] = [];
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(p), {
          vapidDetails: { subject, publicKey: v.publicKey, privateKey: v.privateKey },
          TTL: 6 * 3600,
          urgency: "high",
          // No Topic header: Apple rejects topics that aren't valid base64url (e.g. "order-100", 9 chars)
          // with 400 BadWebPushTopic. The notification tag already replaces an older banner for the same order.
        });
        sent++;
      } catch (e) {
        if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) dead.push(s.id);
        else console.error("[push]", e instanceof WebPushError ? `${e.statusCode} ${e.body}` : (e as Error).message);
      }
    }),
  );
  if (dead.length) await db.delete(t.pushSubscriptions).where(inArray(t.pushSubscriptions.id, dead));
  return { sent, failed: subs.length - sent };
}

/** Banner for a new order: "🛒 طلب جديد #123 · 7 000 د.ج". */
export async function pushNewOrder(id: number) {
  const o = await orderSnapshot(id);
  if (!o) return;
  await pushAll({
    title: `🛒 طلب جديد #${o.id}: ${dzd(o.total)}`,
    body: `${o.customerName} من ${o.wilaya}${o.commune ? ` / ${o.commune}` : ""}\n${o.products}`.slice(0, 240),
    url: `/admin/orders?open=${o.id}`,
    tag: `order-${o.id}`,
    orderId: o.id,
  });
}
