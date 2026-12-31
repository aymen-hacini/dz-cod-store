/**
 * Resolve the Postgres URL. Supports DATABASE_URL or the POSTGRES_* variables that the
 * Vercel <-> Supabase integration injects. Drops vendor query params postgres-js rejects.
 */
export function databaseUrl(kind: "runtime" | "migrate" = "runtime") {
  const env = process.env;
  const raw =
    kind === "migrate"
      ? env.DATABASE_URL_MIGRATE || env.DATABASE_URL || env.POSTGRES_URL_NON_POOLING || env.POSTGRES_URL
      : // Transaction pooler (POSTGRES_URL, port 6543) first. In session mode every open client
      // holds one of only 15 seats, and a paused serverless instance keeps its idle connections
      // open, which filled all seats. src/db/index.ts turns off pipelining, which Supavisor
      // hangs on in transaction mode.
      env.DATABASE_URL || env.POSTGRES_URL || env.POSTGRES_URL_NON_POOLING;
  if (!raw) throw new Error("No database URL: set DATABASE_URL (or connect Supabase in Vercel)");
  const url = new URL(raw);
  const ssl = url.searchParams.get("sslmode");
  for (const k of [...url.searchParams.keys()]) if (k !== "sslmode") url.searchParams.delete(k);
  return { url: url.toString(), ssl: ssl && ssl !== "disable" ? ("require" as const) : undefined };
}
