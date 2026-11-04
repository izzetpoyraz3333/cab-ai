import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { getServerEnv } from "@/lib/env/server";
import { loadMigrations, migrate } from "./migrator.mjs";

/*
 * Database access. Two drivers, one interface:
 *   - DATABASE_URL set  → PostgreSQL via `pg` (TLS required unless DATABASE_SSL=disable).
 *   - no DATABASE_URL   → embedded PostgreSQL (PGlite) persisted under DATA_DIR. It runs in
 *                         this Node process, auto-migrates on boot, and suits development and
 *                         single-instance deployments.
 *
 * Every query runs inside a transaction that first sets the request context. User
 * work switches to the `authenticated` role, so Row Level Security applies exactly as
 * the migrations define it; anonymous work uses `anon`. Only `asService` runs as the
 * owner role, and it is reserved for code paths that have already authorised the caller.
 */

export type Row = Record<string, unknown>;
export type QueryResult<T> = { rows: T[]; rowCount: number };
export interface Tx {
  query<T = Row>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
}
interface Driver {
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
}

/** Normalise timestamps to ISO strings and counts to numbers, identically for both drivers. */
const toIso = (v: string) => new Date(v.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00")).toISOString();
const TYPE_PARSERS: Record<number, (v: string) => unknown> = {
  1184: toIso, // timestamptz
  1114: (v) => toIso(`${v}+00`), // timestamp (stored as UTC)
  1082: (v) => v, // date
  20: (v) => Number(v), // int8 — only used for counts and ids well below 2^53
  1700: (v) => Number(v), // numeric
};

const MIGRATIONS_DIR = resolve(process.cwd(), "database", "migrations");

async function createPgDriver(url: string): Promise<Driver> {
  const pg = await import("pg");
  for (const [oid, parse] of Object.entries(TYPE_PARSERS)) pg.default.types.setTypeParser(Number(oid), parse);
  const mode = getServerEnv().DATABASE_SSL;
  const pool = new pg.default.Pool({
    connectionString: url,
    ssl: mode === "disable" ? false : { rejectUnauthorized: mode !== "no-verify" },
    max: 10,
    idleTimeoutMillis: 30_000,
    statement_timeout: 15_000,
  });
  if (getServerEnv().DB_AUTO_MIGRATE) {
    const client = await pool.connect();
    try {
      await migrate(
        { query: (s, p) => client.query(s, p as unknown[]), exec: (s) => client.query(s) },
        loadMigrations(MIGRATIONS_DIR),
      );
    } finally {
      client.release();
    }
  }
  return {
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const result = await fn({
          query: async (sql, params) => {
            const r = await client.query(sql, params as unknown[]);
            return { rows: r.rows, rowCount: r.rowCount ?? 0 };
          },
        });
        await client.query("commit");
        return result;
      } catch (error) {
        await client.query("rollback").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

/**
 * PGlite reports `affectedRows: 0` for SELECT, so it can't be used alone as a row count.
 * Rows returned (SELECT, RETURNING) win; otherwise the affected count (INSERT/UPDATE/DELETE).
 */
export function pgliteResult<T>(r: { rows: unknown[]; affectedRows?: number }): QueryResult<T> {
  return { rows: r.rows as T[], rowCount: r.rows.length > 0 ? r.rows.length : (r.affectedRows ?? 0) };
}

async function createEmbeddedDriver(dataDir: string): Promise<Driver> {
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = resolve(dataDir, "pglite");
  mkdirSync(dir, { recursive: true });
  const db = new PGlite(dir, { parsers: TYPE_PARSERS });
  await db.waitReady;
  const applied = await migrate(
    { query: (s, p) => db.query(s, p), exec: (s) => db.exec(s) },
    loadMigrations(MIGRATIONS_DIR),
    { lock: false, log: (m) => console.info(`[db] ${m}`) },
  );
  if (applied.length) console.info(`[db] embedded database ready at ${join(dataDir, "pglite")}`);
  return {
    transaction: (fn) =>
      db.transaction(async (tx) =>
        fn({
          query: async (sql, params) => {
            return pgliteResult(await tx.query(sql, params));
          },
        }),
      ),
  };
}

// One driver per process (survives dev hot reloads).
const globalForDb = globalThis as unknown as { __vyraDb?: Promise<Driver> };

function driver(): Promise<Driver> {
  globalForDb.__vyraDb ??= (async () => {
    const env = getServerEnv();
    return env.DATABASE_URL ? createPgDriver(env.DATABASE_URL) : createEmbeddedDriver(env.DATA_DIR);
  })().catch((error) => {
    // Don't cache a failed connection: the next request retries.
    globalForDb.__vyraDb = undefined;
    throw error;
  });
  return globalForDb.__vyraDb;
}

/** Open the database (and migrate, where enabled) before the first request arrives. */
export async function warmUp() {
  const d = await driver();
  await d.transaction((tx) => tx.query("select 1"));
}

export type RequestContext = { userId: string; aal: "aal1" | "aal2" };

/**
 * Marks code running inside a transaction. Opening a second one from there would deadlock the
 * embedded database (one connection) and silently waste a pool connection on PostgreSQL, so it
 * fails loudly instead.
 */
const inTransaction = new AsyncLocalStorage<true>();

async function withContext<T>(role: "anon" | "authenticated" | null, ctx: RequestContext | null, fn: (tx: Tx) => Promise<T>) {
  if (inTransaction.getStore()) throw new Error("Nested database transaction: finish the current one before starting another.");
  const d = await driver();
  return d.transaction((tx) => inTransaction.run(true, async () => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)", [
      ctx?.userId ?? "",
      JSON.stringify(ctx ? { sub: ctx.userId, aal: ctx.aal, role: "authenticated" } : { role: role ?? "service" }),
    ]);
    // Constant strings only — never interpolate input into SET ROLE.
    if (role === "authenticated") await tx.query("set local role authenticated");
    else if (role === "anon") await tx.query("set local role anon");
    return fn(tx);
  }));
}

/** Run as the signed-in user: RLS restricts every statement to their own rows. */
export function asUser<T>(ctx: RequestContext, fn: (tx: Tx) => Promise<T>) {
  return withContext("authenticated", ctx, fn);
}

/** Run as an anonymous visitor (e.g. the public contact form). */
export function asAnon<T>(fn: (tx: Tx) => Promise<T>) {
  return withContext("anon", null, fn);
}

/**
 * Trusted server work (auth, credit accounting, admin). Bypasses RLS — callers must
 * have authenticated and authorised the request first, and pass ids derived from it.
 */
export function asService<T>(fn: (tx: Tx) => Promise<T>) {
  return withContext(null, null, fn);
}

/** Small helpers for the common shapes. */
export async function one<T>(tx: Tx, sql: string, params?: unknown[]): Promise<T | null> {
  return (await tx.query<T>(sql, params)).rows[0] ?? null;
}
export async function many<T>(tx: Tx, sql: string, params?: unknown[]): Promise<T[]> {
  return (await tx.query<T>(sql, params)).rows;
}

/** Postgres error helpers (constraint violations, RAISE EXCEPTION messages). */
export function pgErrorCode(error: unknown): string | undefined {
  return typeof error === "object" && error && "code" in error ? String((error as { code: unknown }).code) : undefined;
}
export function pgErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
