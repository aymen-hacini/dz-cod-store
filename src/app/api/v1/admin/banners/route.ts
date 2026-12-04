import { adminRoute, body } from "@/server/http";
import { adminListBanners, bannerInput, createBanner } from "@/server/services/catalog";

export const GET = adminRoute(async () => ({ items: await adminListBanners() }));
export const POST = adminRoute(async ({ req }) => createBanner(await body(req, bannerInput)), { status: 201 });
