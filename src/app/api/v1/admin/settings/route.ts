import { adminRoute, body } from "@/server/http";
import { getSettings, storeSettingsSchema, updateSettings } from "@/server/services/settings";

export const GET = adminRoute(async () => getSettings());
export const PATCH = adminRoute(async ({ req }) => updateSettings(await body(req, storeSettingsSchema.partial())));
