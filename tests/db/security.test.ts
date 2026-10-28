import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createTestDatabase, createUser, rejection } from "./harness";

let db: PGlite;

beforeAll(async () => {
  db = await createTestDatabase();
});

describe("MFA enforcement in the database", () => {
  it("users without a factor are unaffected (aal1 is enough)", async () => {
    const user = await createUser(db, "plain@example.com");
    await as(db, "authenticated", user, (tx) => tx.query(`insert into projects (title) values ('No MFA')`));
    const r = await as(db, "authenticated", user, (tx) => tx.query(`select id from projects`));
    expect(r.rows).toHaveLength(1);
  });

  it("once a factor is verified, a password-only (aal1) session sees and writes nothing", async () => {
    const user = await createUser(db, "mfa@example.com");
    await as(db, "authenticated", user, (tx) => tx.query(`insert into projects (title) values ('Secret')`));
    await db.query(`insert into auth.mfa_factors (user_id, status) values ($1, 'verified')`, [user]);

    const aal1 = await as(db, "authenticated", user, (tx) => tx.query(`select id from projects`));
    expect(aal1.rows).toHaveLength(0);
    const profileAal1 = await as(db, "authenticated", user, (tx) => tx.query(`select id from profiles`));
    expect(profileAal1.rows).toHaveLength(0);
    const insertAal1 = await rejection(as(db, "authenticated", user, (tx) => tx.query(`insert into projects (title) values ('x')`)));
    expect(insertAal1).toMatch(/row-level security/);

    const aal2 = await as(db, "authenticated", user, (tx) => tx.query(`select id from projects`), { aal: "aal2" });
    expect(aal2.rows).toHaveLength(1);
  });

  it("an unverified (abandoned) enrollment does not lock the user out", async () => {
    const user = await createUser(db, "pending@example.com");
    await db.query(`insert into auth.mfa_factors (user_id, status) values ($1, 'unverified')`, [user]);
    const r = await as(db, "authenticated", user, (tx) => tx.query(`select id from profiles`));
    expect(r.rows).toHaveLength(1);
  });
});

describe("admin roles", () => {
  it("the last admin cannot be removed, others can", async () => {
    const a = await createUser(db, "admin-a@example.com");
    const b = await createUser(db, "admin-b@example.com");
    await db.query(`insert into user_roles (user_id, role, granted_by) values ($1, 'admin', null), ($2, 'admin', $1)`, [a, b]);

    await as(db, "service_role", null, (tx) => tx.query(`delete from user_roles where user_id = $1`, [b]));
    const message = await rejection(as(db, "service_role", null, (tx) => tx.query(`delete from user_roles where user_id = $1`, [a])));
    expect(message).toMatch(/last_admin/);
  });
});

describe("audit log", () => {
  it("is append-only, even for the service role", async () => {
    const actor = await createUser(db, "auditor@example.com");
    await as(db, "service_role", null, (tx) =>
      tx.query(`insert into admin_audit_logs (actor_id, action, target_type, target_id) values ($1, 'user.suspend', 'user', 'x')`, [actor]),
    );
    expect(await rejection(as(db, "service_role", null, (tx) => tx.query(`update admin_audit_logs set action = 'nothing'`)))).toMatch(/append_only/);
    expect(await rejection(as(db, "service_role", null, (tx) => tx.query(`delete from admin_audit_logs`)))).toMatch(/append_only/);
    expect(await rejection(db.query(`truncate admin_audit_logs`))).toMatch(/append_only/);
  });

  it("still allows the actor's account to be deleted (actor_id becomes null)", async () => {
    const actor = await createUser(db, "leaver@example.com");
    await db.query(`insert into admin_audit_logs (actor_id, action, target_type) values ($1, 'plan.update', 'plan')`, [actor]);
    await db.query(`delete from auth.users where id = $1`, [actor]);
    const r = await db.query<{ actor_id: string | null }>(`select actor_id from admin_audit_logs where action = 'plan.update'`);
    expect(r.rows[0].actor_id).toBeNull();
  });
});

describe("Google sign-in metadata", () => {
  it("fills display name and avatar from provider fields, rejecting non-https avatars", async () => {
    const google = await db.query<{ id: string }>(
      `insert into auth.users (email, raw_user_meta_data) values ('g@example.com', '{"full_name":"Ada Lovelace","picture":"https://lh3.googleusercontent.com/a/x"}') returning id`,
    );
    const sketchy = await db.query<{ id: string }>(
      `insert into auth.users (email, raw_user_meta_data) values ('s@example.com', '{"name":"Eve","avatar_url":"http://insecure.example/a.png"}') returning id`,
    );
    const r = await db.query<{ id: string; display_name: string; avatar_url: string | null }>(
      `select id, display_name, avatar_url from profiles where id = any($1::uuid[])`,
      [[google.rows[0].id, sketchy.rows[0].id]],
    );
    const byId = Object.fromEntries(r.rows.map((row) => [row.id, row]));
    expect(byId[google.rows[0].id]).toMatchObject({ display_name: "Ada Lovelace", avatar_url: "https://lh3.googleusercontent.com/a/x" });
    expect(byId[sketchy.rows[0].id]).toMatchObject({ display_name: "Eve", avatar_url: null });
  });
});
