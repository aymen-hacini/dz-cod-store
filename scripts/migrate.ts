/**
 * Apply pending SQL migrations from ./drizzle (same files drizzle-kit writes) on deploy.
 * Uses one connection and waits/retries when the Supabase session pooler is full
 * ("max clients reached"), which happens when the live site and a build overlap.
 */
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { databaseUrl } from "../src/db/url";

const RETRYABLE = /EMAXCONN|max clients|too many clients|remaining connection slots|ECONNRESET|ETIMEDOUT|CONNECT_TIMEOUT/i;

async function main() {
  const conn = databaseUrl("migrate");
  for (let attempt = 1; ; attempt++) {
    const sql = postgres(conn.url, { ssl: conn.ssl, max: 1, prepare: false, fetch_types: false, connect_timeout: 15, onnotice: () => {} });
    try {
      await migrate(drizzle(sql), { migrationsFolder: "./drizzle" });
      await sql.end();
      console.log("[migrate] database is up to date");
      return;
    } catch (e) {
      await sql.end({ timeout: 1 }).catch(() => {});
      const msg = (e as Error).message ?? String(e);
      const cause = (e as { cause?: Error }).cause?.message ?? "";
      if (attempt >= 12 || !RETRYABLE.test(msg + cause)) throw e;
      console.log(`[migrate] database busy (${(msg + " " + cause).trim().slice(0, 120)}), retry ${attempt}/11 in 10s`);
      await new Promise((r) => setTimeout(r, 10_000));
    }
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error("[migrate] failed:", e);
    process.exit(1);
  },
);
