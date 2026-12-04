import { route } from "@/server/http";
import { getProductBySlug } from "@/server/services/catalog";

export const GET = route<{ slug: string }>(async ({ params }) => getProductBySlug(decodeURIComponent(params.slug)));
