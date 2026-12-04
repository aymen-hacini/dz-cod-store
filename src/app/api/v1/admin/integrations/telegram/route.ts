import { adminRoute } from "@/server/http";
import { badRequest } from "@/server/errors";
import { getIntegrations, updateIntegrations } from "@/server/services/integrations";
import { detectTelegramChat, telegramBotInfo } from "@/server/services/notify";

/** The connected bot ({username, fromEnv}) or null. */
export const GET = adminRoute(async () => ({ bot: await telegramBotInfo((await getIntegrations()).telegram) }));

/** Detect the chat ID from the last message sent to the bot, save it and enable notifications. */
export const POST = adminRoute(async () => {
  const cfg = await getIntegrations();
  try {
    const found = await detectTelegramChat(cfg.telegram);
    await updateIntegrations({ telegram: { chatId: found.chatId, enabled: true } });
    return found;
  } catch (e) {
    throw badRequest(e instanceof Error ? e.message : "خطأ");
  }
});
