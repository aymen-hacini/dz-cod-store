import { adminRoute, body } from "@/server/http";
import { adminListCategories, categoryInput, createCategory } from "@/server/services/catalog";

export const GET = adminRoute(async () => ({ items: await adminListCategories() }));
export const POST = adminRoute(async ({ req }) => createCategory(await body(req, categoryInput)), { status: 201 });
