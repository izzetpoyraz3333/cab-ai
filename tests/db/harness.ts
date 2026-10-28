import { join } from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { loadMigrations, migrate } from "@/lib/db/migrator.mjs";

/**
 * Boots an in-memory PostgreSQL (PGlite) and applies every file in database/migrations
 * through the same migrator the app uses — roles, the `auth` schema, RLS policies and
 * RPCs are all real. Only the request context (`as`) is set by hand, exactly the way
 * src/lib/db sets it for each request.
 */
const migrations = loadMigrations(join(process.cwd(), "database", "migrations"));

export async function createTestDatabase() {
  const db = new PGlite();
  await migrate({ query: (s, p) => db.query(s, p), exec: (s) => db.exec(s) }, migrations, { lock: false });
  return db;
}

export async function createUser(db: PGlite, email: string) {
  const res = await db.query<{ id: string }>(`insert into auth.users (email) values ($1) returning id`, [email]);
  return res.rows[0].id;
}

type Role = "anon" | "authenticated" | "service_role";

/** Run `fn` inside a transaction as the given database role and (optionally) user. */
export async function as<T>(
  db: PGlite,
  role: Role,
  userId: string | null,
  fn: (tx: Transaction) => Promise<T>,
  { aal = "aal1" }: { aal?: "aal1" | "aal2" } = {},
) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? ""]);
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: userId, aal })]);
    await tx.exec(`set local role ${role}`);
    return fn(tx);
  });
}

/** Expect a promise to reject with a Postgres error whose message contains `fragment`. */
export async function rejection(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("Expected the operation to fail, but it succeeded");
}
