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
    // Runs through the Supabase transaction pooler (see url.ts): a database connection is only
    // taken while a query or transaction runs, so idle or paused instances hold none.
    // One query in flight per connection: Supavisor hangs on pipelined queries in transaction mode.
    // No prepared statements or type introspection so it also works behind a pooler.
    max: 2,
    max_pipeline: 1,
    query_timeout: 20,
    prepare: false,
    fetch_types: false,
    idle_timeout: 5,
    connect_timeout: 10,
  });
if (process.env.NODE_ENV !== "production") globalForDb.pg = client;

export const db = drizzle(client, { schema });
export type DB = typeof db;
export * as t from "./schema";
