import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { acquireLock, bootstrapInitialAdmin, type Driver } from "@/lib/db";
import { createTestDatabase, createUser } from "./harness";

/* Hosting without a shell: the first admin from INITIAL_ADMIN_EMAIL, and the single-process lock. */

let db: PGlite;
const driver = (): Driver => ({ transaction: (fn) => db.transaction((tx) => fn({ query: async (s, p) => ({ ...(await tx.query(s, p)), rowCount: 0 }) as never })) });
const admins = async () => (await db.query<{ user_id: string }>("select user_id from public.user_roles where role = 'admin'")).rows.map((r) => r.user_id);

beforeAll(async () => {
  db = await createTestDatabase();
});

describe("INITIAL_ADMIN_EMAIL", () => {
  it("does nothing until the account exists and is verified", async () => {
    await bootstrapInitialAdmin(driver(), "owner@example.com");
    expect(await admins()).toEqual([]);
    await db.query("insert into auth.users (email) values ('owner@example.com')");
    await bootstrapInitialAdmin(driver(), "owner@example.com");
    expect(await admins()).toEqual([]);
  });

  it("grants admin once, audited, and never adds a second admin later", async () => {
    await db.query("update auth.users set email_verified_at = now() where email = 'owner@example.com'");
    await bootstrapInitialAdmin(driver(), "OWNER@example.com");
    const [owner] = await admins();
    expect(owner).toBeTruthy();
    const audit = await db.query<{ details: { via: string } }>("select details from public.admin_audit_logs where action = 'user.role_granted' and target_id = $1", [owner]);
    expect(audit.rows[0]?.details.via).toBe("INITIAL_ADMIN_EMAIL");

    const other = await createUser(db, "someone@example.com");
    await bootstrapInitialAdmin(driver(), "someone@example.com");
    expect(await admins()).toEqual([owner]);
    expect(await admins()).not.toContain(other);
  });
});

describe("single-process lock", () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "vyra-lock-"));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("refuses when another live process holds the database", () => {
    writeFileSync(join(dir, "pglite.lock"), String(process.ppid));
    expect(() => acquireLock(dir)).toThrow(/already open in process/);
  });

  it("takes over a stale lock and records its own PID", () => {
    writeFileSync(join(dir, "pglite.lock"), "999999999");
    acquireLock(dir);
    expect(readFileSync(join(dir, "pglite.lock"), "utf8")).toBe(String(process.pid));
  });
});
