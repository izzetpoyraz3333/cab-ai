import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createTestDatabase, createUser, rejection } from "./harness";

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
});

describe("auth schema", () => {
  const privateTables = ["users", "identities", "sessions", "mfa_factors", "recovery_codes", "one_time_tokens", "rate_limits"];

  it.each(privateTables)("request roles cannot read auth.%s", async (table) => {
    const user = await createUser(db, `reader-${table}@example.com`);
    for (const role of ["anon", "authenticated"] as const) {
      const message = await rejection(as(db, role, role === "anon" ? null : user, (tx) => tx.query(`select * from auth.${table}`)));
      expect(message).toMatch(/permission denied/);
    }
  });

  it("request roles cannot read the migration history", async () => {
    for (const role of ["anon", "authenticated"] as const) {
      expect(await rejection(as(db, role, null, (tx) => tx.query(`select * from public.schema_migrations`)))).toMatch(/permission denied/);
    }
  });

  it("request roles cannot call the rate limiter", async () => {
    const message = await rejection(as(db, "authenticated", null, (tx) => tx.query(`select auth.hit_rate_limit('x', 1, 60)`)));
    expect(message).toMatch(/permission denied/);
  });

  it("auth.uid() and auth.jwt() reflect the request context", async () => {
    const user = await createUser(db, "ctx@example.com");
    const r = await as(db, "authenticated", user, (tx) => tx.query<{ uid: string; aal: string }>(`select auth.uid() as uid, auth.jwt()->>'aal' as aal`), { aal: "aal2" });
    expect(r.rows[0]).toEqual({ uid: user, aal: "aal2" });
    const anon = await as(db, "anon", null, (tx) => tx.query<{ uid: string | null }>(`select auth.uid() as uid`));
    expect(anon.rows[0].uid).toBeNull();
  });

  it("emails are stored lower-case and unique", async () => {
    expect(await rejection(db.query(`insert into auth.users (email) values ('Mixed@Example.com')`))).toMatch(/check/);
    await createUser(db, "dup@example.com");
    expect(await rejection(createUser(db, "dup@example.com"))).toMatch(/unique|duplicate/);
  });

  it("only scrypt hashes are accepted as passwords and session ids must be hashes", async () => {
    expect(await rejection(db.query(`insert into auth.users (email, password_hash) values ('plain@example.com', 'hunter2')`))).toMatch(/check/);
    const user = await createUser(db, "sess@example.com");
    expect(
      await rejection(db.query(`insert into auth.sessions (id, user_id, expires_at) values ('raw-token', $1, now() + interval '1 day')`, [user])),
    ).toMatch(/check/);
  });

  it("a user can have at most one verified authenticator", async () => {
    const user = await createUser(db, "totp@example.com");
    await db.query(`insert into auth.mfa_factors (user_id, status) values ($1, 'verified')`, [user]);
    await db.query(`insert into auth.mfa_factors (user_id, status) values ($1, 'unverified')`, [user]);
    expect(await rejection(db.query(`insert into auth.mfa_factors (user_id, status) values ($1, 'verified')`, [user]))).toMatch(/unique|duplicate/);
  });
});

describe("auth.hit_rate_limit", () => {
  it("allows up to the limit inside the window, then refuses", async () => {
    const hit = async () => (await db.query<{ ok: boolean }>(`select auth.hit_rate_limit('login:a', 3, 60) as ok`)).rows[0].ok;
    expect([await hit(), await hit(), await hit(), await hit()]).toEqual([true, true, true, false]);
  });

  it("starts a new window once the old one has expired", async () => {
    await db.query(`select auth.hit_rate_limit('login:b', 1, 60)`);
    expect((await db.query<{ ok: boolean }>(`select auth.hit_rate_limit('login:b', 1, 60) as ok`)).rows[0].ok).toBe(false);
    await db.query(`update auth.rate_limits set window_start = now() - interval '2 minutes' where key = 'login:b'`);
    expect((await db.query<{ ok: boolean }>(`select auth.hit_rate_limit('login:b', 1, 60) as ok`)).rows[0].ok).toBe(true);
  });

  it("counts keys independently", async () => {
    await db.query(`select auth.hit_rate_limit('login:c', 1, 60)`);
    expect((await db.query<{ ok: boolean }>(`select auth.hit_rate_limit('login:d', 1, 60) as ok`)).rows[0].ok).toBe(true);
  });
});

describe("embedded driver row counts", () => {
  it("counts SELECT rows, RETURNING rows and affected rows correctly", async () => {
    const { pgliteResult } = await import("@/lib/db");
    expect(pgliteResult(await db.query("select 1 as x union all select 2")).rowCount).toBe(2);
    expect(pgliteResult(await db.query("select 1 where false")).rowCount).toBe(0);
    const user = await createUser(db, "rowcount@example.com");
    expect(pgliteResult(await db.query("update auth.users set last_sign_in_at = now() where id = $1", [user])).rowCount).toBe(1);
    expect(pgliteResult(await db.query("update auth.users set last_sign_in_at = now() where id = $1 returning id", [user])).rowCount).toBe(1);
  });
});
