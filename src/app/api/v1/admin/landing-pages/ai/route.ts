import { adminRoute, body } from "@/server/http";
import { aiLandingInput, generateLanding } from "@/server/services/ai-landing";
import { rateLimit } from "@/server/rate-limit";

export const maxDuration = 300;

/**
 * Write a landing page draft in Algerian Arabic for a product (not saved).
 * {"productId":1,"angle":"benefits"|"problem"|"gift"|"premium"|"offer","notes":"...","reviews":true}
 * Returns {title, slug, productId, headline, content} ready for POST /admin/landing-pages.
 */
export const POST = adminRoute(async ({ req, admin }) => {
  rateLimit(`ai-landing:${admin.id}`, 20, 60 * 60_000);
  return generateLanding(await body(req, aiLandingInput));
});
