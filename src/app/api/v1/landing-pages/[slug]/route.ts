import { route } from "@/server/http";
import { getLandingBySlug } from "@/server/services/catalog";

export const GET = route<{ slug: string }>(async ({ params }) => getLandingBySlug(decodeURIComponent(params.slug)));
