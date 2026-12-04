import { adminRoute, body, intParam } from "@/server/http";
import { adminGetProduct, deleteProduct, productPatch, updateProduct } from "@/server/services/catalog";

type P = { id: string };
export const GET = adminRoute<P>(async ({ params }) => adminGetProduct(intParam(params.id)));
export const PATCH = adminRoute<P>(async ({ req, params }) => updateProduct(intParam(params.id), await body(req, productPatch)));
export const DELETE = adminRoute<P>(async ({ params }) => deleteProduct(intParam(params.id)));
