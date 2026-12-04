import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "crypto";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";

export const SESSION_COOKIE = "admin_session";
const TOKEN_TTL_DAYS = 30;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET is missing or too short");
  return new TextEncoder().encode(s);
}

export type AdminIdentity = { id: number; email: string; name: string };

export async function signAdminToken(admin: AdminIdentity) {
  return new SignJWT({ email: admin.email, name: admin.name })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(admin.id))
    .setIssuedAt()
    .setExpirationTime(`${TOKEN_TTL_DAYS}d`)
    .sign(secret());
}

export async function verifyAdminToken(token: string): Promise<AdminIdentity | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    return { id: Number(payload.sub), email: String(payload.email), name: String(payload.name) };
  } catch {
    return null;
  }
}

export const hashApiToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const newApiToken = () => `sk_${randomBytes(24).toString("base64url")}`;

async function identityFromApiToken(token: string): Promise<AdminIdentity | null> {
  const row = await db
    .select({ id: t.admins.id, email: t.admins.email, name: t.admins.name, tokenId: t.apiTokens.id })
    .from(t.apiTokens)
    .innerJoin(t.admins, eq(t.admins.id, t.apiTokens.adminId))
    .where(eq(t.apiTokens.tokenHash, hashApiToken(token)))
    .limit(1);
  if (!row[0]) return null;
  await db.update(t.apiTokens).set({ lastUsedAt: new Date() }).where(eq(t.apiTokens.id, row[0].tokenId));
  return { id: row[0].id, email: row[0].email, name: row[0].name };
}

/** Resolve the admin from a Bearer token (JWT or sk_ API token) or the session cookie. */
export async function getAdminFromRequest(req: Request): Promise<AdminIdentity | null> {
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) {
    const token = auth.slice(7).trim();
    return token.startsWith("sk_") ? identityFromApiToken(token) : verifyAdminToken(token);
  }
  return getAdminFromCookies();
}

export async function getAdminFromCookies(): Promise<AdminIdentity | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  return token ? verifyAdminToken(token) : null;
}

export async function setSessionCookie(token: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TOKEN_TTL_DAYS * 24 * 3600,
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}
