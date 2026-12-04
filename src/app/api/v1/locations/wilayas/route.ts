import { route } from "@/server/http";
import { listWilayas } from "@/server/services/locations";

export const GET = route(async () => {
  const rows = await listWilayas();
  return {
    items: rows.map((w) => ({ code: w.code, nameAr: w.nameAr, nameFr: w.nameFr, homePrice: w.homePrice, deskPrice: w.deskAvailable ? w.deskPrice : null })),
  };
});
