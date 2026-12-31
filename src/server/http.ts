import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { ZodError, type ZodType } from "zod";
import { ApiError, unauthorized } from "./errors";
import { getAdminFromRequest, type AdminIdentity } from "./auth";

type Ctx<P> = { params: Promise<P> };

type HandlerArgs<P> = { req: Request; params: P; admin: AdminIdentity | null };

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function errorResponse(err: unknown) {
  if (err instanceof ApiError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message, details: err.details } },
      { status: err.status, headers: CORS_HEADERS },
    );
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "validation_error",
          message: "البيانات غير صالحة",
          details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        },
      },
      { status: 422, headers: CORS_HEADERS },
    );
  }
  console.error("[api] unhandled", err);
  return NextResponse.json(
    { error: { code: "internal_error", message: "حدث خطأ غير متوقع" } },
    { status: 500, headers: CORS_HEADERS },
  );
}

/**
 * Wrap a route handler: JSON responses, consistent errors, optional admin auth.
 * Return a plain object to send it as JSON, or a Response to send it as is.
 */
export function route<P = Record<string, string>>(
  fn: (a: HandlerArgs<P>) => Promise<unknown>,
  opts: { auth?: boolean; status?: number } = {},
) {
  return async (req: Request, ctx: Ctx<P>) => {
    try {
      const admin = opts.auth ? await getAdminFromRequest(req) : null;
      if (opts.auth && !admin) throw unauthorized();
      const result = await fn({ req, params: (await ctx?.params) ?? ({} as P), admin });
      // Any admin change (products, stock, banners, settings, order status) refreshes the cached storefront.
      if (admin && req.method !== "GET") revalidateTag("storefront", { expire: 0 });
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true }, { status: opts.status ?? 200, headers: CORS_HEADERS });
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export const adminRoute = <P = Record<string, string>>(
  fn: (a: HandlerArgs<P> & { admin: AdminIdentity }) => Promise<unknown>,
  opts: { status?: number } = {},
) => route<P>((a) => fn(a as HandlerArgs<P> & { admin: AdminIdentity }), { ...opts, auth: true });

export async function body<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new ApiError(400, "invalid_json", "صيغة JSON غير صالحة");
  }
  return schema.parse(json);
}

export function query(req: Request) {
  return new URL(req.url).searchParams;
}

export function intParam(v: string | undefined | null, name = "id") {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new ApiError(400, "bad_request", `${name} غير صالح`);
  return n;
}

export const preflight = () => new Response(null, { status: 204, headers: CORS_HEADERS });
