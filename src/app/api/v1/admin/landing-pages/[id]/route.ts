import { adminRoute, body, intParam } from "@/server/http";
import { adminGetLandingPage, deleteLandingPage, landingInput, updateLandingPage } from "@/server/services/catalog";

type P = { id: string };
export const GET = adminRoute<P>(async ({ params }) => adminGetLandingPage(intParam(params.id)));
export const PATCH = adminRoute<P>(async ({ req, params }) => updateLandingPage(intParam(params.id), await body(req, landingInput.partial())));
export const DELETE = adminRoute<P>(async ({ params }) => deleteLandingPage(intParam(params.id)));
