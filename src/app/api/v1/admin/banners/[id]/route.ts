import { adminRoute, body, intParam } from "@/server/http";
import { bannerInput, deleteBanner, updateBanner } from "@/server/services/catalog";

type P = { id: string };
export const PATCH = adminRoute<P>(async ({ req, params }) => updateBanner(intParam(params.id), await body(req, bannerInput.partial())));
export const DELETE = adminRoute<P>(async ({ params }) => deleteBanner(intParam(params.id)));
