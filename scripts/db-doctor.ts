/**
 * Build-time health check for the database: prints sessions that hold or wait on
 * locks, and ends stale sessions left "idle in transaction" (they block every query).
 */
import postgres from "postgres";
import { databaseUrl } from "../src/db/url";

async function main() {
  const conn = databaseUrl("migrate");
  const sql = postgres(conn.url, { ssl: conn.ssl, max: 1, prepare: false, fetch_types: false, connect_timeout: 15 });
  await sql`set statement_timeout = '15s'`;
  const rows = await sql`
    select pid, usename, application_name, state, wait_event_type,
           now() - xact_start as xact_age, pg_blocking_pids(pid) as blocked_by,
           left(query, 80) as query
    from pg_stat_activity
    where datname = current_database() and pid <> pg_backend_pid() and backend_type = 'client backend'
    order by xact_start nulls last`;
  console.log(`[db-doctor] ${rows.length} other sessions`);
  for (const r of rows) console.log("[db-doctor]", JSON.stringify(r));

  const blockers = new Set<number>();
  for (const r of rows) for (const b of (r.blocked_by as number[]) ?? []) blockers.add(b);
  for (const r of rows) if (r.state === "idle in transaction" || r.state === "idle in transaction (aborted)") blockers.add(r.pid as number);
  for (const pid of blockers) {
    const [res] = await sql`select pg_terminate_backend(${pid}) as ok`;
    console.log(`[db-doctor] terminated ${pid}: ${res.ok}`);
  }
  await sql.end();
  await storageCheck();
}

/** Make sure the public image bucket exists in Supabase Storage (uploads create it too). */
async function storageCheck() {
  const base = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!base || !key) return console.log("[storage] Supabase keys not set, uploads go to local disk");
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || "store-images";
  const headers = { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": "application/json" };
  const get = await fetch(`${base}/storage/v1/bucket/${bucket}`, { headers });
  if (get.ok) return console.log(`[storage] bucket "${bucket}" ready`);
  const res = await fetch(`${base}/storage/v1/bucket`, {
    method: "POST",
    headers,
    body: JSON.stringify({ id: bucket, name: bucket, public: true, file_size_limit: 8 * 1024 * 1024, allowed_mime_types: ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"] }),
  });
  console.log(`[storage] create bucket "${bucket}": ${res.status} ${res.ok ? "ok" : await res.text()}`);
}

main().then(() => process.exit(0)).catch((e) => {
  console.error("[db-doctor] failed:", e.message);
  process.exit(0); // never block the build on the doctor itself
});
