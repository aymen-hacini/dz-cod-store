import { route } from "@/server/http";
import { listPublicBanners } from "@/server/services/catalog";

export const GET = route(async () => ({ items: await listPublicBanners() }));
