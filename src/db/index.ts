import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { databaseUrl } from "./url";

const conn = databaseUrl();

const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };

const client =
  globalForDb.pg ??
  postgres(conn.url, {
    ssl: conn.ssl,
    max: process.env.NODE_ENV === "production" ? 5 : 3,
    prepare: false, // works with Supabase / Neon poolers
  });
if (process.env.NODE_ENV !== "production") globalForDb.pg = client;

export const db = drizzle(client, { schema });
export type DB = typeof db;
export * as t from "./schema";
