// @ts-check
/**
 * Database connection for CLI scripts, mirroring src/lib/db: PostgreSQL when DATABASE_URL
 * is set, otherwise the embedded PGlite database under DATA_DIR.
 *
 * Run scripts through npm (`npm run db:migrate`), which loads .env.local / .env.
 * The embedded database is a single-process store: stop the app before running a script
 * against it.
 */
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

export const MIGRATIONS_DIR = resolve(process.cwd(), "database", "migrations");

/** @returns {Promise<{ query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>, exec: (sql: string) => Promise<unknown>, close: () => Promise<void>, embedded: boolean }>} */
export async function connect() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const pg = (await import("pg")).default;
    const mode = process.env.DATABASE_SSL || "require";
    const client = new pg.Client({
      connectionString: url,
      ssl: mode === "disable" ? false : { rejectUnauthorized: mode !== "no-verify" },
    });
    await client.connect();
    return {
      query: (sql, params) => client.query(sql, /** @type {any[]} */ (params)),
      exec: (sql) => client.query(sql),
      close: () => client.end(),
      embedded: false,
    };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  // `||`, not `??`: an empty `DATA_DIR=` line in .env must fall back to the default like the app does.
  const dir = resolve(process.env.DATA_DIR || ".data", "pglite");
  mkdirSync(dir, { recursive: true });
  const db = new PGlite(dir);
  await db.waitReady;
  return {
    query: (sql, params) => db.query(sql, params),
    exec: (sql) => db.exec(sql),
    close: () => db.close(),
    embedded: true,
  };
}
