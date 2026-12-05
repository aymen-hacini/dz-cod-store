import { route, intParam } from "@/server/http";
import { listCommunes } from "@/server/services/locations";
import { getIntegrations } from "@/server/services/integrations";
import { stopDeskFlags } from "@/server/services/ecotrack";

/**
 * Communes of a wilaya. When DHD (ECOTRACK) is connected, each commune also says whether
 * DHD has a stop desk there (desk: true/false), so the checkout can list only those for
 * stop desk delivery. desk is left out when DHD isn't connected or doesn't answer.
 */
export const GET = route<{ code: string }>(async ({ params }) => {
  const code = intParam(params.code, "code");
  const rows = await listCommunes(code);
  let flags: Map<number, boolean> | null = null;
  try {
    const dhd = (await getIntegrations()).carriers.dhd;
    if (dhd.enabled && dhd.token) flags = await stopDeskFlags(dhd, code, rows);
  } catch (e) {
    console.warn("[communes] DHD stop desks unavailable:", (e as Error).message);
  }
  return {
    deskSource: flags ? "dhd" : null,
    items: rows.map((c) => ({
      id: c.id,
      nameAr: c.nameAr,
      nameFr: c.nameFr,
      homePrice: c.homePrice,
      ...(flags ? { desk: flags.get(c.id) ?? false } : {}),
    })),
  };
});
