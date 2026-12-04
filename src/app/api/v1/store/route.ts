import { route } from "@/server/http";
import { getSettings } from "@/server/services/settings";

/** Public store info (name, logo, contact, checkout options). */
export const GET = route(async () => getSettings());
