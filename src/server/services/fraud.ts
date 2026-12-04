/**
 * Fake order protection: phone / IP blacklist, per-day limits and a risk score.
 */
import { and, count, desc, eq, gte, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, t } from "@/db";
import { normalizePhone } from "@/lib/format";
import { ApiError, notFound } from "../errors";
import { getIntegrations } from "./integrations";

export type Kind = "phone" | "ip";

export const blacklistInput = z.object({
  kind: z.enum(["phone", "ip"]),
  value: z.string().trim().min(3).max(60),
  reason: z.string().trim().max(200).nullable().optional(),
  orderId: z.number().int().nullable().optional(),
});

const clean = (kind: Kind, v: string) => (kind === "phone" ? normalizePhone(v) : v.trim().toLowerCase());

export async function listBlacklist(opts: { kind?: Kind; q?: string; page?: number; limit?: number }) {
  const limit = Math.min(opts.limit ?? 50, 200);
  const page = Math.max(opts.page ?? 1, 1);
  const where = and(opts.kind ? eq(t.blacklist.kind, opts.kind) : undefined, opts.q ? sql`${t.blacklist.value} ilike ${`%${opts.q}%`}` : undefined);
  const [items, [{ total }]] = await Promise.all([
    db.select().from(t.blacklist).where(where).orderBy(desc(t.blacklist.createdAt)).limit(limit).offset((page - 1) * limit),
    db.select({ total: count() }).from(t.blacklist).where(where),
  ]);
  return { items, total, page, limit };
}

export async function addToBlacklist(input: z.infer<typeof blacklistInput>) {
  const value = clean(input.kind, input.value);
  const [row] = await db
    .insert(t.blacklist)
    .values({ kind: input.kind, value, reason: input.reason ?? null, orderId: input.orderId ?? null })
    .onConflictDoUpdate({ target: [t.blacklist.kind, t.blacklist.value], set: { reason: sql`coalesce(excluded.reason, ${t.blacklist.reason})` } })
    .returning();
  return row;
}

export async function removeFromBlacklist(id: number) {
  const [row] = await db.delete(t.blacklist).where(eq(t.blacklist.id, id)).returning({ id: t.blacklist.id });
  if (!row) throw notFound("العنصر");
  return { ok: true };
}

/** Block the phone and/or IP of an order. */
export async function blockOrder(orderId: number, what: { phone?: boolean; ip?: boolean }, reason?: string) {
  const [o] = await db.select({ phone: t.orders.phone, ip: t.orders.ip }).from(t.orders).where(eq(t.orders.id, orderId));
  if (!o) throw notFound("الطلب");
  const added: string[] = [];
  if (what.phone) {
    await addToBlacklist({ kind: "phone", value: o.phone, reason: reason ?? `طلب #${orderId}`, orderId });
    added.push(o.phone);
  }
  if (what.ip && o.ip) {
    await addToBlacklist({ kind: "ip", value: o.ip, reason: reason ?? `طلب #${orderId}`, orderId });
    added.push(o.ip);
  }
  return { added };
}

/** Called when an order is marked spam: blacklist its phone if the setting is on. */
export async function onMarkedSpam(orderIds: number[]) {
  if (!orderIds.length) return;
  const cfg = await getIntegrations();
  if (!cfg.fraud.autoBlacklistSpam) return;
  const rows = await db.select({ id: t.orders.id, phone: t.orders.phone }).from(t.orders).where(inArray(t.orders.id, orderIds));
  for (const r of rows) await addToBlacklist({ kind: "phone", value: r.phone, reason: `علامة مزيف على الطلب #${r.id}`, orderId: r.id });
}

export async function findBlocked(phone: string, ip: string | null) {
  const conds = [and(eq(t.blacklist.kind, "phone"), eq(t.blacklist.value, normalizePhone(phone)))];
  if (ip) conds.push(and(eq(t.blacklist.kind, "ip"), eq(t.blacklist.value, ip.toLowerCase())));
  const [hit] = await db.select().from(t.blacklist).where(or(...conds)).limit(1);
  if (hit) await db.update(t.blacklist).set({ hits: sql`${t.blacklist.hits} + 1` }).where(eq(t.blacklist.id, hit.id));
  return hit ?? null;
}

// ---------------------------------------------------------------- risk score
const BAD: ("returned" | "spam" | "cancelled" | "failed")[] = ["returned", "spam", "cancelled", "failed"];

function nameLooksFake(name: string) {
  const n = name.trim();
  if (/\d/.test(n)) return true;
  const letters = n.replace(/[^\p{L}]/gu, "");
  if (letters.length < 3) return true;
  if (/(.)\1{3,}/u.test(n)) return true; // aaaa
  if (/^(test|tests|aaa|azer|qwer|asdf|xxx|fake|zzz)/i.test(n)) return true;
  return false;
}

function phoneLooksFake(phone: string) {
  const d = phone.slice(2); // after 05/06/07
  if (/^(\d)\1{6,}$/.test(d)) return true; // 0555555555
  if ("0123456789".includes(d.slice(0, 6)) || "9876543210".includes(d.slice(0, 6))) return true;
  return false;
}

const BOT_UA = /bot|crawl|spider|curl|wget|python|httpclient|headless|phantom|axios|node-fetch|go-http/i;

export type Risk = { score: number; reasons: string[] };

/**
 * Check an incoming checkout. Throws when the phone/IP is blocked or a daily limit is hit,
 * otherwise returns a 0-100 risk score with the reasons (shown to the confirmation team).
 */
export async function screenOrder(input: { phone: string; customerName: string; ip: string | null; userAgent: string | null; elapsedMs?: number | null }): Promise<Risk> {
  const cfg = (await getIntegrations()).fraud;
  const refuse = (code: string) => new ApiError(403, code, cfg.blockedMessage);

  if (await findBlocked(input.phone, input.ip)) throw refuse("blocked");

  const day = new Date(Date.now() - 24 * 3600_000);
  const [phoneHist, phoneToday, ipToday, ipPhones] = await Promise.all([
    db.select({ status: t.orders.status, n: count() }).from(t.orders).where(eq(t.orders.phone, input.phone)).groupBy(t.orders.status),
    db.select({ n: count() }).from(t.orders).where(and(eq(t.orders.phone, input.phone), gte(t.orders.createdAt, day))),
    input.ip ? db.select({ n: count() }).from(t.orders).where(and(eq(t.orders.ip, input.ip), gte(t.orders.createdAt, day))) : Promise.resolve([{ n: 0 }]),
    input.ip
      ? db.select({ n: sql<number>`count(distinct ${t.orders.phone})::int` }).from(t.orders).where(and(eq(t.orders.ip, input.ip), gte(t.orders.createdAt, day)))
      : Promise.resolve([{ n: 0 }]),
  ]);

  if (cfg.maxOrdersPerPhonePerDay && phoneToday[0].n >= cfg.maxOrdersPerPhonePerDay) throw refuse("phone_limit");
  if (cfg.maxOrdersPerIpPerDay && ipToday[0].n >= cfg.maxOrdersPerIpPerDay) throw refuse("ip_limit");

  let score = 0;
  const reasons: string[] = [];
  const add = (n: number, why: string) => {
    score += n;
    reasons.push(why);
  };
  const hist = Object.fromEntries(phoneHist.map((r) => [r.status, r.n])) as Record<string, number>;
  const bad = BAD.reduce((n, s) => n + (hist[s] ?? 0), 0);
  const delivered = hist.delivered ?? 0;
  if (hist.returned) add(Math.min(hist.returned * 25, 50), `${hist.returned} طلب مسترجع سابقا بهذا الرقم`);
  if (hist.spam) add(40, "طلب سابق مصنف مزيف بهذا الرقم");
  if ((hist.cancelled ?? 0) + (hist.failed ?? 0) >= 2) add(15, "طلبات ملغاة سابقا بهذا الرقم");
  if (delivered > 0 && delivered >= bad) {
    score -= 25;
    reasons.push(`عميل موثوق: ${delivered} طلب مستلم`);
  }
  if (ipPhones[0].n >= 2) add(Math.min(ipPhones[0].n * 12, 40), `${ipPhones[0].n} أرقام مختلفة من نفس الجهاز اليوم`);
  if (nameLooksFake(input.customerName)) add(20, "الاسم يبدو غير حقيقي");
  if (phoneLooksFake(input.phone)) add(35, "رقم هاتف مشبوه");
  if (!input.userAgent || BOT_UA.test(input.userAgent)) add(35, "متصفح آلي (بوت)");
  if (input.elapsedMs != null && input.elapsedMs < 4000) add(25, "ملء الاستمارة بسرعة غير طبيعية");

  score = Math.max(0, Math.min(100, score));
  if (cfg.blockScore && score >= cfg.blockScore) throw refuse("high_risk");
  return { score, reasons };
}
