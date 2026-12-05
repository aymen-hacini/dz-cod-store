/**
 * Outgoing notifications for orders: Telegram messages and Google Sheets rows.
 * Called with `after()` from route handlers so they never slow down checkout.
 */
import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { dzd } from "@/lib/format";
import { STATUS_LABELS, type OrderStatus } from "@/lib/status";
import { getIntegrations, type Integrations } from "./integrations";

export async function orderSnapshot(id: number) {
  const [o] = await db
    .select({
      id: t.orders.id,
      createdAt: t.orders.createdAt,
      status: t.orders.status,
      customerName: t.orders.customerName,
      phone: t.orders.phone,
      wilayaCode: t.orders.wilayaCode,
      wilaya: t.wilayas.nameAr,
      commune: t.communes.nameAr,
      deliveryType: t.orders.deliveryType,
      subtotal: t.orders.subtotal,
      shippingCost: t.orders.shippingCost,
      total: t.orders.total,
      carrier: t.orders.carrier,
      trackingNumber: t.orders.trackingNumber,
      source: t.orders.source,
      note: t.orders.note,
    })
    .from(t.orders)
    .innerJoin(t.wilayas, eq(t.wilayas.code, t.orders.wilayaCode))
    .leftJoin(t.communes, eq(t.communes.id, t.orders.communeId))
    .where(eq(t.orders.id, id));
  if (!o) return null;
  const items = await db.select({ name: t.orderItems.productName, qty: t.orderItems.quantity }).from(t.orderItems).where(eq(t.orderItems.orderId, id));
  return { ...o, products: items.map((i) => `${i.name} ×${i.qty}`).join(" + "), quantity: items.reduce((n, i) => n + i.qty, 0) };
}
type Snapshot = NonNullable<Awaited<ReturnType<typeof orderSnapshot>>>;

// ---------------------------------------------------------------- Telegram
const esc = (s: unknown) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

/** The bot token from the admin settings, or the store's own bot (TELEGRAM_BOT_TOKEN). */
export const botToken = (cfg: Integrations["telegram"]) => cfg.botToken || process.env.TELEGRAM_BOT_TOKEN || "";

export async function sendTelegram(cfg: Integrations["telegram"], html: string) {
  const res = await fetch(`https://api.telegram.org/bot${botToken(cfg)}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: cfg.chatId, text: html, parse_mode: "HTML", disable_web_page_preview: true }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => {
    throw new Error("تعذر الاتصال بتيليغرام");
  });
  const data = (await res.json().catch(() => null)) as { ok?: boolean; description?: string } | null;
  if (!data?.ok) {
    const d = data?.description ?? "";
    throw new Error(/chat not found/i.test(d) ? "معرف المحادثة غير صحيح، أو لم تضغط Start في البوت" : /unauthorized/i.test(d) ? "توكن البوت غير صحيح" : d || `Telegram HTTP ${res.status}`);
  }
}

function telegramText(o: Snapshot, siteUrl?: string) {
  return [
    `🛒 <b>طلب جديد #${o.id}</b>`,
    ``,
    `👤 ${esc(o.customerName)}`,
    `📞 <code>${esc(o.phone)}</code>`,
    `📍 ${o.wilayaCode} - ${esc(o.wilaya)}${o.commune ? ` / ${esc(o.commune)}` : ""} (${o.deliveryType === "desk" ? "مكتب" : "منزل"})`,
    `📦 ${esc(o.products)}`,
    `💰 <b>${dzd(o.total)}</b> (التوصيل ${dzd(o.shippingCost)})`,
    o.source ? `🔗 ${esc(o.source)}` : null,
    siteUrl ? `\n<a href="${siteUrl}/admin/orders">فتح الطلبات</a>` : null,
  ]
    .filter((l) => l !== null)
    .join("\n");
}

// ---------------------------------------------------------------- Google Sheets (Apps Script web app)
export async function postToSheet(url: string, payload: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    redirect: "follow",
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Google Sheets HTTP ${res.status}`);
  let data: { ok?: boolean; error?: string } | null = null;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Google Sheets: الرابط لا يعيد استجابة صحيحة. تأكد من نشر السكربت كتطبيق ويب للجميع.");
  }
  if (!data?.ok) throw new Error(`Google Sheets: ${data?.error ?? "خطأ"}`);
}

function sheetRow(o: Snapshot) {
  return {
    id: o.id,
    date: o.createdAt.toISOString(),
    status: STATUS_LABELS[o.status as OrderStatus],
    name: o.customerName,
    phone: o.phone,
    wilaya: `${o.wilayaCode} - ${o.wilaya}`,
    commune: o.commune ?? "",
    delivery: o.deliveryType === "desk" ? "مكتب" : "منزل",
    products: o.products,
    quantity: o.quantity,
    subtotal: o.subtotal,
    shipping: o.shippingCost,
    total: o.total,
    carrier: o.carrier ?? "",
    tracking: o.trackingNumber ?? "",
    source: o.source ?? "",
    note: o.note ?? "",
  };
}

// ---------------------------------------------------------------- entry points
export async function onOrderCreated(id: number, siteUrl?: string) {
  const [cfg, o] = await Promise.all([getIntegrations(), orderSnapshot(id)]);
  if (!o) return;
  const jobs: Promise<unknown>[] = [];
  jobs.push(import("./push").then((m) => m.pushNewOrder(id)));
  if (cfg.telegram.enabled && botToken(cfg.telegram) && cfg.telegram.chatId) jobs.push(sendTelegram(cfg.telegram, telegramText(o, siteUrl)));
  if (cfg.sheets.enabled && cfg.sheets.webhookUrl) {
    jobs.push(postToSheet(cfg.sheets.webhookUrl, { event: "order", order: sheetRow(o) }).then(() => db.update(t.orders).set({ sheetSyncedAt: new Date() }).where(eq(t.orders.id, id))));
  }
  const results = await Promise.allSettled(jobs);
  for (const r of results) if (r.status === "rejected") console.error("[notify] order", id, r.reason instanceof Error ? r.reason.message : r.reason);
}

/** Keep the Google Sheet row in sync when an order changes status. */
export async function onOrderChanged(ids: number[]) {
  const cfg = await getIntegrations();
  if (!cfg.sheets.enabled || !cfg.sheets.webhookUrl || !ids.length) return;
  for (const id of ids.slice(0, 200)) {
    const o = await orderSnapshot(id);
    if (!o) continue;
    await postToSheet(cfg.sheets.webhookUrl, { event: "order", order: sheetRow(o) })
      .then(() => db.update(t.orders).set({ sheetSyncedAt: new Date() }).where(eq(t.orders.id, id)))
      .catch((e) => console.error("[notify] sheet", id, e instanceof Error ? e.message : e));
  }
}

export async function testTelegram(cfg: Integrations["telegram"]) {
  await sendTelegram(cfg, "✅ تم ربط بوت تيليغرام بمتجرك بنجاح. ستصلك هنا إشعارات الطلبات الجديدة.");
  return { ok: true };
}

/** Find the chat that last wrote to the bot (after the admin pressed Start or added it to a group). */
export async function detectTelegramChat(cfg: Integrations["telegram"]) {
  const token = botToken(cfg);
  if (!token) throw new Error("لا يوجد بوت مضبوط");
  const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates?limit=50&allowed_updates=${encodeURIComponent('["message","my_chat_member"]')}`, { signal: AbortSignal.timeout(10_000) });
  const data = (await res.json().catch(() => null)) as { ok?: boolean; description?: string; result?: Record<string, { chat?: { id: number; title?: string; first_name?: string; username?: string } }>[] } | null;
  if (!data?.ok) throw new Error(data?.description || "تعذر الاتصال بتيليغرام");
  const chats = (data.result ?? []).map((u) => (u.message ?? u.my_chat_member)?.chat).filter(Boolean);
  const chat = chats[chats.length - 1];
  if (!chat) throw new Error("لم نجد أي رسالة. افتح البوت في تيليغرام واضغط Start ثم أعد المحاولة.");
  const [me] = [await fetch(`https://api.telegram.org/bot${token}/getMe`).then((r) => r.json()).catch(() => null)];
  return { chatId: String(chat.id), name: chat.title || chat.first_name || chat.username || "", bot: me?.result?.username ?? null };
}

export async function telegramBotInfo(cfg: Integrations["telegram"]) {
  const token = botToken(cfg);
  if (!token) return null;
  const me = await fetch(`https://api.telegram.org/bot${token}/getMe`, { signal: AbortSignal.timeout(8000) }).then((r) => r.json()).catch(() => null);
  return me?.ok ? { username: me.result.username as string, fromEnv: !cfg.botToken } : null;
}

export async function testSheet(url: string) {
  await postToSheet(url, { event: "test" });
  return { ok: true };
}

/** The Apps Script the admin pastes into their Google Sheet (Extensions → Apps Script). */
export const SHEETS_SCRIPT = `// متجرك ← Google Sheets
// يضيف كل طلب جديد في سطر، ويحدّث نفس السطر عند تغيّر حالة الطلب.
const HEADERS = ["رقم الطلب","التاريخ","الحالة","الاسم","الهاتف","الولاية","البلدية","التوصيل","المنتجات","الكمية","المجموع الفرعي","سعر التوصيل","الإجمالي","شركة الشحن","رقم التتبع","المصدر","ملاحظة"];
const KEYS = ["id","date","status","name","phone","wilaya","commune","delivery","products","quantity","subtotal","shipping","total","carrier","tracking","source","note"];

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const body = JSON.parse(e.postData.contents);
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(HEADERS);
      sheet.setFrozenRows(1);
      sheet.setRightToLeft(true);
    }
    if (body.event === "order") {
      const o = body.order;
      const row = KEYS.map(function (k) { return k === "phone" ? "'" + o[k] : o[k]; });
      const ids = sheet.getRange(1, 1, sheet.getLastRow(), 1).getValues().map(function (r) { return String(r[0]); });
      const at = ids.indexOf(String(o.id));
      if (at > 0) sheet.getRange(at + 1, 1, 1, row.length).setValues([row]);
      else sheet.appendRow(row);
    }
    return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) })).setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}
`;
