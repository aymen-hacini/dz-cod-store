import { adminRoute, intParam } from "@/server/http";
import { parcelLabel } from "@/server/services/orders";

/** Shipping label PDF from the carrier (DHD / ECOTRACK). */
export const GET = adminRoute<{ id: string }>(async ({ params }) => parcelLabel(intParam(params.id)));
