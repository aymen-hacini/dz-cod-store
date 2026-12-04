import { route, intParam } from "@/server/http";
import { listCommunes } from "@/server/services/locations";

export const GET = route<{ code: string }>(async ({ params }) => {
  const rows = await listCommunes(intParam(params.code, "code"));
  return { items: rows.map((c) => ({ id: c.id, nameAr: c.nameAr, nameFr: c.nameFr, homePrice: c.homePrice })) };
});
