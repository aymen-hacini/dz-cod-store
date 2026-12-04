import { adminRoute, intParam } from "@/server/http";
import { deleteApiToken } from "@/server/services/admins";

export const DELETE = adminRoute<{ id: string }>(async ({ params, admin }) => deleteApiToken(admin.id, intParam(params.id)));
