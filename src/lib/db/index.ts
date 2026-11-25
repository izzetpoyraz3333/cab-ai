import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
export interface Driver {
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
  /** Embedded only: a gzipped dump of the data directory, taken while the app runs. */
  dump?: () => Promise<Blob>;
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

/**
 * The embedded database must be opened by ONE process. Hosting panels (Passenger) can start a
 * second instance; without this lock both would write the same files and corrupt them. A lock
 * left by a crashed process (its PID no longer runs) is taken over.
 */
export function acquireLock(dataDir: string) {
  const lock = join(dataDir, "pglite.lock");
  if (existsSync(lock)) {
    const pid = Number(readFileSync(lock, "utf8").trim());
    let alive = false;
    if (Number.isInteger(pid) && pid > 0 && pid !== process.pid) {
      try {
        process.kill(pid, 0);
        alive = true;
      } catch (error) {
        // EPERM: the process exists but belongs to someone else — still alive.
        alive = (error as NodeJS.ErrnoException).code === "EPERM";
      }
    }
    if (alive) {
      throw new Error(`The embedded database is already open in process ${pid}. Run a single instance of the app (see DEPLOY.md).`);
    }
  }
  writeFileSync(lock, String(process.pid));
  const release = () => {
    try {
      if (readFileSync(lock, "utf8").trim() === String(process.pid)) rmSync(lock);
    } catch {
      /* already gone */
    }
  };
  // Next.js exits the process on SIGTERM/SIGINT itself; a hard kill leaves a stale lock, which
  // the PID check above takes over.
  process.once("exit", release);
}

/** RESTORE_BACKUP: the gzipped data directory to load, when no database exists yet. */
function restoreSource(dataDir: string, dir: string): Blob | undefined {
  const name = getServerEnv().RESTORE_BACKUP;
  if (!name) return undefined;
  if (existsSync(join(dir, "PG_VERSION"))) {
    console.warn(`[db] RESTORE_BACKUP=${name} ignored: a database already exists. Rename ${dir} first to restore.`);
    return undefined;
  }
  const backup = join(dataDir, "backups", name);
  const file = join(backup, "database.tar.gz");
  if (!existsSync(file)) throw new Error(`RESTORE_BACKUP: ${file} not found`);
  const uploads = join(backup, "uploads");
  if (existsSync(uploads)) cpSync(uploads, join(dataDir, "uploads"), { recursive: true });
  console.info(`[db] restoring the embedded database from ${backup}`);
  return new Blob([readFileSync(file)]);
}

async function createEmbeddedDriver(dataDir: string): Promise<Driver> {
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = resolve(dataDir, "pglite");
  mkdirSync(dir, { recursive: true });
  acquireLock(dataDir);
  const loadDataDir = restoreSource(dataDir, dir);
  const db = new PGlite(dir, { parsers: TYPE_PARSERS, ...(loadDataDir ? { loadDataDir } : {}) });
  await db.waitReady;
  const applied = await migrate(
    { query: (s, p) => db.query(s, p), exec: (s) => db.exec(s) },
    loadMigrations(MIGRATIONS_DIR),
    { lock: false, log: (m) => console.info(`[db] ${m}`) },
  );
  if (applied.length) console.info(`[db] embedded database ready at ${join(dataDir, "pglite")}`);
  return {
    dump: async () => db.dumpDataDir("gzip") as Promise<Blob>,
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
    const d = await (env.DATABASE_URL ? createPgDriver(env.DATABASE_URL) : createEmbeddedDriver(env.DATA_DIR));
    if (env.INITIAL_ADMIN_EMAIL) await bootstrapInitialAdmin(d, env.INITIAL_ADMIN_EMAIL);
    return d;
  })().catch((error) => {
    // Don't cache a failed connection: the next request retries.
    globalForDb.__vyraDb = undefined;
    throw error;
  });
  return globalForDb.__vyraDb;
}

/**
 * INITIAL_ADMIN_EMAIL: on hosting without a shell (no `npm run admin:grant`), make that
 * registered, email-verified account the first administrator — only while no admin exists, so
 * the variable can't be used to add admins later. Audited like the CLI grant.
 */
export async function bootstrapInitialAdmin(d: Driver, email: string) {
  await d.transaction(async (tx) => {
    const admins = await tx.query("select 1 from public.user_roles where role = 'admin' limit 1");
    if (admins.rows.length) return;
    const user = await tx.query<{ id: string }>("select id from auth.users where email = $1 and email_verified_at is not null", [email.toLowerCase()]);
    const id = user.rows[0]?.id;
    if (!id) {
      console.warn("[db] INITIAL_ADMIN_EMAIL: no verified account with that email yet — register and confirm it, then restart the app.");
      return;
    }
    await tx.query("insert into public.user_roles (user_id, role) values ($1, 'admin') on conflict do nothing", [id]);
    await tx.query(
      "insert into public.admin_audit_logs (actor_id, action, target_type, target_id, details) values (null, 'user.role_granted', 'user', $1, $2::jsonb)",
      [id, JSON.stringify({ role: "admin", via: "INITIAL_ADMIN_EMAIL" })],
    );
    console.info("[db] INITIAL_ADMIN_EMAIL: administrator granted. Remove the variable now.");
  });
}

/** Embedded database only: a gzipped dump taken while the app keeps running (null for PostgreSQL). */
export async function dumpEmbeddedDatabase(): Promise<Blob | null> {
  const d = await driver();
  return d.dump ? d.dump() : null;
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
