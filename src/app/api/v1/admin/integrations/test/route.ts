import { z } from "zod";
import { adminRoute, body } from "@/server/http";
import { badRequest } from "@/server/errors";
import { getIntegrations } from "@/server/services/integrations";
import { testCarrier } from "@/server/services/carriers";
import { botToken, testSheet, testTelegram } from "@/server/services/notify";

const input = z.object({ target: z.enum(["dhd", "zr_express", "yalidine", "telegram", "sheets"]) });

/** Check saved credentials: {"target":"dhd"|"zr_express"|"yalidine"|"telegram"|"sheets"}. */
export const POST = adminRoute(async ({ req }) => {
  const { target } = await body(req, input);
  const cfg = await getIntegrations();
  try {
    if (target === "telegram") {
      if (!botToken(cfg.telegram) || !cfg.telegram.chatId) throw badRequest("أدخل معرف المحادثة أولا");
      return await testTelegram(cfg.telegram);
    }
    if (target === "sheets") {
      if (!cfg.sheets.webhookUrl) throw badRequest("أدخل رابط السكربت أولا");
      return await testSheet(cfg.sheets.webhookUrl);
    }
    return await testCarrier(cfg, target);
  } catch (e) {
    if (e instanceof Error && !("status" in e)) throw badRequest(e.message);
    throw e;
  }
});
