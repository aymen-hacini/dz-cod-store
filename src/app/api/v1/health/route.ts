import { route } from "@/server/http";
import { db } from "@/db";
import { sql } from "drizzle-orm";

export const GET = route(async () => {
  await db.execute(sql`select 1`);
  return { ok: true, version: "v1", time: new Date().toISOString() };
});
