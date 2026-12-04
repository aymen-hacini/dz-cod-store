import { adminRoute, body, intParam } from "@/server/http";
import { categoryInput, deleteCategory, updateCategory } from "@/server/services/catalog";

type P = { id: string };
export const PATCH = adminRoute<P>(async ({ req, params }) => updateCategory(intParam(params.id), await body(req, categoryInput.partial())));
export const DELETE = adminRoute<P>(async ({ params }) => deleteCategory(intParam(params.id)));
