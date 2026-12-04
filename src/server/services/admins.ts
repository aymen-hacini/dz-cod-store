import bcrypt from "bcryptjs";
import { desc, eq, and } from "drizzle-orm";
import { db, t } from "@/db";
import { ApiError, notFound } from "../errors";
import { hashApiToken, newApiToken, signAdminToken } from "../auth";

export async function login(email: string, password: string) {
  const [a] = await db.select().from(t.admins).where(eq(t.admins.email, email.toLowerCase().trim()));
  if (!a || !(await bcrypt.compare(password, a.passwordHash))) {
    throw new ApiError(401, "invalid_credentials", "البريد الإلكتروني أو كلمة المرور غير صحيحة");
  }
  const identity = { id: a.id, email: a.email, name: a.name };
  return { token: await signAdminToken(identity), admin: identity };
}

export async function createAdmin(email: string, name: string, password: string) {
  const [row] = await db
    .insert(t.admins)
    .values({ email: email.toLowerCase().trim(), name, passwordHash: await bcrypt.hash(password, 10) })
    .onConflictDoNothing()
    .returning({ id: t.admins.id, email: t.admins.email, name: t.admins.name });
  return row;
}

export async function changePassword(adminId: number, current: string, next: string) {
  const [a] = await db.select().from(t.admins).where(eq(t.admins.id, adminId));
  if (!a || !(await bcrypt.compare(current, a.passwordHash))) throw new ApiError(400, "bad_password", "كلمة المرور الحالية غير صحيحة");
  await db.update(t.admins).set({ passwordHash: await bcrypt.hash(next, 10) }).where(eq(t.admins.id, adminId));
  return { ok: true };
}

export const listApiTokens = (adminId: number) =>
  db
    .select({ id: t.apiTokens.id, name: t.apiTokens.name, lastUsedAt: t.apiTokens.lastUsedAt, createdAt: t.apiTokens.createdAt })
    .from(t.apiTokens)
    .where(eq(t.apiTokens.adminId, adminId))
    .orderBy(desc(t.apiTokens.createdAt));

/** Long-lived token for the mobile app or other projects. Shown once. */
export async function createApiToken(adminId: number, name: string) {
  const token = newApiToken();
  const [row] = await db
    .insert(t.apiTokens)
    .values({ adminId, name, tokenHash: hashApiToken(token) })
    .returning({ id: t.apiTokens.id, name: t.apiTokens.name, createdAt: t.apiTokens.createdAt });
  return { ...row, token };
}

export async function deleteApiToken(adminId: number, id: number) {
  const [row] = await db
    .delete(t.apiTokens)
    .where(and(eq(t.apiTokens.id, id), eq(t.apiTokens.adminId, adminId)))
    .returning({ id: t.apiTokens.id });
  if (!row) throw notFound("المفتاح");
  return row;
}
