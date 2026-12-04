import { adminRoute, body } from "@/server/http";
import { adminListLandingPages, createLandingPage, landingInput } from "@/server/services/catalog";

export const GET = adminRoute(async () => ({ items: await adminListLandingPages() }));
export const POST = adminRoute(async ({ req }) => createLandingPage(await body(req, landingInput)), { status: 201 });
