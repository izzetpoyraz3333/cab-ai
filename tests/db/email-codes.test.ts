import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createTestDatabase, createUser, rejection } from "./harness";
import { consumeEmailCode, issueEmailCode } from "@/lib/auth/email-codes";
import type { Tx } from "@/lib/db";

/* Six-digit email codes (auth.email_codes) and email as a second-factor type. */

let db: PGlite;
let alice: string;
const tx = () => db as unknown as Tx;
const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");

beforeAll(async () => {
  db = await createTestDatabase();
  alice = await createUser(db, "alice@example.com");
});

describe("email codes", () => {
  it("a code works once, only for its purpose, and is stored hashed", async () => {
    const code = await issueEmailCode(alice, "email_verification", tx());
    expect(code).toMatch(/^\d{6}$/);
    const stored = (await db.query<{ code_hash: string }>(`select code_hash from auth.email_codes where user_id = $1`, [alice])).rows[0];
    expect(stored.code_hash).not.toContain(code);
    expect(await consumeEmailCode(tx(), alice, "password_reset", code)).toBe(false);
    expect(await consumeEmailCode(tx(), alice, "email_verification", code)).toBe(true);
    expect(await consumeEmailCode(tx(), alice, "email_verification", code)).toBe(false);
  });

  it("five wrong guesses kill the code; a new code replaces the old one", async () => {
    const code = await issueEmailCode(alice, "mfa", tx());
    for (let i = 0; i < 5; i++) expect(await consumeEmailCode(tx(), alice, "mfa", wrong(code))).toBe(false);
    expect(await consumeEmailCode(tx(), alice, "mfa", code)).toBe(false);
    const fresh = await issueEmailCode(alice, "mfa", tx());
    if (fresh !== code) expect(await consumeEmailCode(tx(), alice, "mfa", code)).toBe(false);
    expect(await consumeEmailCode(tx(), alice, "mfa", fresh)).toBe(true);
  });

  it("expired codes and malformed input are refused", async () => {
    const code = await issueEmailCode(alice, "password_reset", tx());
    await db.query(`update auth.email_codes set expires_at = now() - interval '1 second' where user_id = $1 and purpose = 'password_reset'`, [alice]);
    expect(await consumeEmailCode(tx(), alice, "password_reset", code)).toBe(false);
    expect(await consumeEmailCode(tx(), alice, "password_reset", "12345")).toBe(false);
    expect(await consumeEmailCode(tx(), alice, "password_reset", "abcdef")).toBe(false);
  });

  it("request roles can't read or write codes", async () => {
    expect(await rejection(as(db, "authenticated", alice, (t) => t.query(`select * from auth.email_codes`)))).toMatch(/permission denied/);
    expect(await rejection(as(db, "anon", null, (t) => t.query(`select * from auth.email_codes`)))).toMatch(/permission denied/);
  });
});

describe("email as a second factor", () => {
  it("is a valid factor type, enforces 2FA in RLS, and only one verified factor exists", async () => {
    const bob = await createUser(db, "bob@example.com");
    await db.query(`insert into auth.mfa_factors (user_id, factor_type, status, verified_at) values ($1, 'email', 'verified', now())`, [bob]);
    // aal1 session of an enrolled user sees nothing of their own data.
    const rows = await as(db, "authenticated", bob, (t) => t.query(`select id from profiles where id = $1`, [bob]));
    expect(rows.rows).toHaveLength(0);
    expect(
      await rejection(db.query(`insert into auth.mfa_factors (user_id, factor_type, status, verified_at) values ($1, 'totp', 'verified', now())`, [bob])),
    ).toMatch(/duplicate key/);
    expect(await rejection(db.query(`insert into auth.mfa_factors (user_id, factor_type) values ($1, 'sms')`, [bob]))).toMatch(/check constraint/);
  });
});
