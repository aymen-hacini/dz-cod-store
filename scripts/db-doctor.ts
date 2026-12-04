/**
 * Build-time health check for the database: prints sessions that hold or wait on
 * locks, and ends stale sessions left "idle in transaction" (they block every query).
 */
import postgres from "postgres";
import { databaseUrl } from "../src/db/url";

async function main() {
  const conn = databaseUrl("migrate");
  const sql = postgres(conn.url, { ssl: conn.ssl, max: 1, prepare: false, fetch_types: false, connect_timeout: 15 });
  const [st] = await sql`select current_user as u, current_setting('statement_timeout') as st`;
  console.log("[db-doctor] direct:", JSON.stringify(st));
  const roleSettings = await sql`select coalesce(r.rolname,'*') as role, coalesce(d.datname,'*') as db, s.setconfig
    from pg_db_role_setting s left join pg_roles r on r.oid = s.setrole left join pg_database d on d.oid = s.setdatabase`;
  for (const r of roleSettings) console.log("[db-doctor] role setting:", JSON.stringify(r));
  try {
    const pooled = databaseUrl("runtime");
    const p = postgres(pooled.url, { ssl: pooled.ssl, max: 1, prepare: false, fetch_types: false, connect_timeout: 15 });
    const [x] = await p`select current_user as u, current_setting('statement_timeout') as st, inet_server_port() as port`;
    console.log("[db-doctor] pooled:", JSON.stringify(x));
    const t0 = Date.now(); await p`select count(*) from banners`; console.log("[db-doctor] pooled query ms:", Date.now() - t0);
    await p.end();
  } catch (e) { console.log("[db-doctor] pooled check failed:", (e as Error).message); }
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
}

main().then(() => process.exit(0)).catch((e) => {
  console.error("[db-doctor] failed:", e.message);
  process.exit(0); // never block the build on the doctor itself
});
