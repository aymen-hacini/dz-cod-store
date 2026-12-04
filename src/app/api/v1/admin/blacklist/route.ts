import { adminRoute, body, query } from "@/server/http";
import { addToBlacklist, blacklistInput, listBlacklist } from "@/server/services/fraud";

/** List blocked phones / IPs. ?kind=phone|ip&q=&page= */
export const GET = adminRoute(async ({ req }) => {
  const q = query(req);
  const kind = q.get("kind");
  return listBlacklist({ kind: kind === "phone" || kind === "ip" ? kind : undefined, q: q.get("q") ?? undefined, page: Number(q.get("page")) || 1 });
});

/** Block a phone or IP: {"kind":"phone"|"ip","value":"0555...","reason":"..."} */
export const POST = adminRoute(async ({ req }) => addToBlacklist(await body(req, blacklistInput)), { status: 201 });
