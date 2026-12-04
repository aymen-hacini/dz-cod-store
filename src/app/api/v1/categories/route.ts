import { route } from "@/server/http";
import { listPublicCategories } from "@/server/services/catalog";

export const GET = route(async () => ({ items: await listPublicCategories() }));
