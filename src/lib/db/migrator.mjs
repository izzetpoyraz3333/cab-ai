// @ts-check
/**
 * Ordered SQL migrations with checksums and a lock. Shared by the app (embedded mode
 * auto-migrates on boot), `npm run db:migrate`, and the test suite.
 *
 * Plain JavaScript so the CLI can run it with Node directly.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * @typedef {{ query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>, exec: (sql: string) => Promise<unknown> }} MigrationClient
 * @typedef {{ name: string, sql: string, checksum: string }} Migration
 */

/** @param {string} dir @returns {Migration[]} */
export function loadMigrations(dir) {
  return readdirSync(dir)
    .filter((f) => /^\d{14}_[a-z0-9_]+\.sql$/.test(f))
    .sort()
    .map((name) => {
      const sql = readFileSync(join(dir, name), "utf8");
      return { name, sql, checksum: createHash("sha256").update(sql).digest("hex") };
    });
}

/**
 * Apply pending migrations. Every file runs in its own transaction; a checksum mismatch
 * on an already-applied file aborts before anything runs (never edit applied migrations).
 *
 * @param {MigrationClient} client
 * @param {Migration[]} migrations
 * @param {{ lock?: boolean, log?: (msg: string) => void }} [options]
 * @returns {Promise<string[]>} names of newly applied migrations
 */
export async function migrate(client, migrations, { lock = true, log = () => {} } = {}) {
  // Session-level advisory lock: concurrent deploys queue instead of racing.
  if (lock) await client.query("select pg_advisory_lock(727001)");
  try {
    await client.exec(`
      create table if not exists public.schema_migrations (
        name text primary key,
        checksum text not null,
        applied_at timestamptz not null default now()
      );
      revoke all on public.schema_migrations from public;
    `);
    const { rows } = await client.query("select name, checksum from public.schema_migrations");
    const applied = new Map(rows.map((r) => [r.name, r.checksum]));

    for (const m of migrations) {
      const known = applied.get(m.name);
      if (known && known !== m.checksum) {
        throw new Error(`Migration ${m.name} was modified after it was applied. Add a new migration instead.`);
      }
    }

    const done = [];
    for (const m of migrations) {
      if (applied.has(m.name)) continue;
      log(`applying ${m.name}`);
      await client.exec("begin");
      try {
        await client.exec(m.sql);
        await client.query("insert into public.schema_migrations (name, checksum) values ($1, $2)", [m.name, m.checksum]);
        await client.exec("commit");
      } catch (error) {
        await client.exec("rollback");
        throw new Error(`Migration ${m.name} failed: ${/** @type {Error} */ (error).message}`);
      }
      done.push(m.name);
    }
    // Request roles must never see migration bookkeeping.
    await client.exec("revoke all on public.schema_migrations from anon, authenticated");
    return done;
  } finally {
    if (lock) await client.query("select pg_advisory_unlock(727001)");
  }
}
