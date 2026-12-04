import { openapiSpec } from "@/lib/openapi";

export function GET(req: Request) {
  const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
  return Response.json(openapiSpec(origin), { headers: { "Access-Control-Allow-Origin": "*" } });
}
