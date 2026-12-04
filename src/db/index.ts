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
    // Small pool per serverless instance; no prepared statements or type
    // introspection so it also works behind a pooler.
    max: 3,
    prepare: false,
    fetch_types: false,
    idle_timeout: 20,
    connect_timeout: 10,
  });
if (process.env.NODE_ENV !== "production") globalForDb.pg = client;

export const db = drizzle(client, { schema });
export type DB = typeof db;
export * as t from "./schema";
