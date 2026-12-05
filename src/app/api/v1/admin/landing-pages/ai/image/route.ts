import { adminRoute, body } from "@/server/http";
import { aiImageInput, generatePoster } from "@/server/services/ai-landing";
import { getSettings } from "@/server/services/settings";
import { rateLimit } from "@/server/rate-limit";

export const maxDuration = 120;

/**
 * Make one vertical 9:16 poster for a landing page with Gemini's image model, from the
 * product photos and a brief returned by POST /admin/landing-pages/ai (visuals[i]).
 * {"productId":1,"visual":{"role":"hero","scene":"...","overlay":"..."},"withText":true}
 * Returns {url} of the saved image.
 */
export const POST = adminRoute(async ({ req, admin }) => {
  rateLimit(`ai-image:${admin.id}`, 60, 60 * 60_000);
  const input = await body(req, aiImageInput);
  if (!input.color) {
    const c = (await getSettings()).primaryColor;
    if (/^#[0-9a-f]{6}$/i.test(c ?? "")) input.color = c;
  }
  return generatePoster(input);
});
