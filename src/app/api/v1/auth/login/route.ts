import { z } from "zod";
import { route, body } from "@/server/http";
import { login } from "@/server/services/admins";
import { setSessionCookie } from "@/server/auth";
import { rateLimit } from "@/server/rate-limit";

/**
 * Log in. Returns a Bearer token (valid 30 days) for API clients such as the mobile app.
 * Pass {"cookie": true} from the browser admin to also get a session cookie.
 */
export const POST = route(async ({ req }) => {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  rateLimit(`login:${ip}`, 10, 15 * 60_000);
  const input = await body(req, z.object({ email: z.string().email(), password: z.string().min(1), cookie: z.boolean().optional() }));
  const res = await login(input.email, input.password);
  if (input.cookie) await setSessionCookie(res.token);
  return res;
});
