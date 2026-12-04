import { route, body } from "@/server/http";
import { draftInput, saveDraft } from "@/server/services/orders";
import { rateLimit } from "@/server/rate-limit";

/** Save a partly filled checkout form, used for abandoned-cart recovery. */
export const POST = route(async ({ req }) => {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  rateLimit(`draft:${ip}`, 60, 10 * 60_000);
  return saveDraft(await body(req, draftInput));
});
