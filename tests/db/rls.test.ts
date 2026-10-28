import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createTestDatabase, createUser, rejection } from "./harness";

let db: PGlite;
let alice: string;
let bob: string;
let aliceBrand: string;
let aliceProject: string;

beforeAll(async () => {
  db = await createTestDatabase();
  alice = await createUser(db, "alice@example.com");
  bob = await createUser(db, "bob@example.com");

  aliceBrand = await as(db, "authenticated", alice, async (tx) => {
    const r = await tx.query<{ id: string }>(`insert into brands (name) values ('Alice Co') returning id`);
    return r.rows[0].id;
  });
  aliceProject = await as(db, "authenticated", alice, async (tx) => {
    const r = await tx.query<{ id: string }>(
      `insert into projects (title, brand_id) values ('Spring launch', $1) returning id`,
      [aliceBrand],
    );
    return r.rows[0].id;
  });
});

describe("profiles", () => {
  it("are created automatically for new auth users", async () => {
    const r = await db.query<{ email: string; plan_id: string }>(`select email, plan_id from profiles where id = $1`, [alice]);
    expect(r.rows[0]).toEqual({ email: "alice@example.com", plan_id: "free" });
  });

  it("take the sign-up language as their locale, ignoring unsupported values", async () => {
    const insert = (meta: string) =>
      db.query<{ id: string }>(`insert into auth.users (email, raw_user_meta_data) values ($1, $2::jsonb) returning id`, [
        `${crypto.randomUUID()}@example.com`,
        meta,
      ]);
    const turkish = (await insert('{"locale":"tr"}')).rows[0].id;
    const bogus = (await insert('{"locale":"xx"}')).rows[0].id;
    const r = await db.query<{ id: string; locale: string }>(`select id, locale from profiles where id = any($1::uuid[])`, [[turkish, bogus]]);
    expect(Object.fromEntries(r.rows.map((row) => [row.id, row.locale]))).toEqual({ [turkish]: "tr", [bogus]: "en" });
  });

  it("are only readable by their owner", async () => {
    const rows = await as(db, "authenticated", bob, (tx) => tx.query(`select id from profiles`));
    expect(rows.rows).toEqual([{ id: bob }]);
  });

  it("allow editing the display name", async () => {
    await as(db, "authenticated", alice, (tx) => tx.query(`update profiles set display_name = 'Alice' where id = $1`, [alice]));
    const r = await db.query<{ display_name: string }>(`select display_name from profiles where id = $1`, [alice]);
    expect(r.rows[0].display_name).toBe("Alice");
  });

  it("do not let users upgrade their own plan or unsuspend themselves", async () => {
    const planError = await rejection(
      as(db, "authenticated", alice, (tx) => tx.query(`update profiles set plan_id = 'team' where id = $1`, [alice])),
    );
    expect(planError).toMatch(/permission denied/);
    const suspendError = await rejection(
      as(db, "authenticated", alice, (tx) => tx.query(`update profiles set is_suspended = false where id = $1`, [alice])),
    );
    expect(suspendError).toMatch(/permission denied/);
  });
});

describe("cross-user isolation", () => {
  it("hides another user's brands and projects", async () => {
    const brands = await as(db, "authenticated", bob, (tx) => tx.query(`select id from brands`));
    const projects = await as(db, "authenticated", bob, (tx) => tx.query(`select id from projects`));
    expect(brands.rows).toHaveLength(0);
    expect(projects.rows).toHaveLength(0);
  });

  it("silently ignores updates and deletes on another user's rows", async () => {
    const updated = await as(db, "authenticated", bob, (tx) =>
      tx.query(`update projects set title = 'pwned' where id = $1`, [aliceProject]),
    );
    const deleted = await as(db, "authenticated", bob, (tx) => tx.query(`delete from brands where id = $1`, [aliceBrand]));
    expect(updated.affectedRows).toBe(0);
    expect(deleted.affectedRows).toBe(0);
    const r = await db.query<{ title: string }>(`select title from projects where id = $1`, [aliceProject]);
    expect(r.rows[0].title).toBe("Spring launch");
  });

  it("rejects inserting rows owned by someone else", async () => {
    const message = await rejection(
      as(db, "authenticated", bob, (tx) => tx.query(`insert into projects (user_id, title) values ($1, 'Fake')`, [alice])),
    );
    expect(message).toMatch(/row-level security/);
  });

  it("rejects linking a project to another user's brand", async () => {
    const message = await rejection(
      as(db, "authenticated", bob, (tx) =>
        tx.query(`insert into projects (title, brand_id) values ('Sneaky', $1)`, [aliceBrand]),
      ),
    );
    expect(message).toMatch(/row-level security/);
  });

  it("rejects attaching a campaign to another user's project", async () => {
    const message = await rejection(
      as(db, "authenticated", bob, (tx) =>
        tx.query(
          `insert into campaigns (title, objective, platform, input_data, project_id) values ('x', 'sales', 'instagram', '{}', $1)`,
          [aliceProject],
        ),
      ),
    );
    expect(message).toMatch(/row-level security/);
  });

  it("does not let users write assets, jobs or ledger rows directly", async () => {
    for (const sql of [
      `insert into generated_assets (asset_type, title, content) values ('text', 't', '{}')`,
      `insert into generation_jobs (user_id, feature, provider, model, idempotency_key, usage_units) values (auth.uid(), 'campaign', 'x', 'y', 'abcdefgh', 0)`,
      `insert into usage_ledger (user_id, event_type, units, period, idempotency_key) values (auth.uid(), 'adjustment', -1000, current_date, 'free-credits')`,
    ]) {
      const message = await rejection(as(db, "authenticated", bob, (tx) => tx.query(sql)));
      expect(message).toMatch(/permission denied|row-level security/);
    }
  });
});

describe("anonymous access", () => {
  it("sees no user data", async () => {
    for (const table of ["profiles", "brands", "projects", "campaigns", "generated_assets", "generation_jobs", "usage_ledger"]) {
      const r = await as(db, "anon", null, (tx) => tx.query(`select * from ${table}`)).catch((e: Error) => e);
      if (r instanceof Error) expect(r.message).toMatch(/permission denied/);
      else expect(r.rows).toHaveLength(0);
    }
  });

  it("can submit a contact message but not read any", async () => {
    await as(db, "anon", null, (tx) =>
      tx.query(`insert into contact_messages (name, email, message) values ('Eve', 'eve@example.com', 'Hello there team')`),
    );
    const message = await rejection(as(db, "anon", null, (tx) => tx.query(`select * from contact_messages`)));
    expect(message).toMatch(/permission denied/);
  });

  it("can read plans for the pricing page", async () => {
    const r = await as(db, "anon", null, (tx) => tx.query(`select id from plans order by sort_order`));
    expect(r.rows.map((row) => (row as { id: string }).id)).toEqual(["free", "pro", "team"]);
  });
});

describe("roles and privileged functions", () => {
  it("is_admin() is false for normal users and true after a role grant", async () => {
    const before = await as(db, "authenticated", alice, (tx) => tx.query<{ is_admin: boolean }>(`select is_admin()`));
    expect(before.rows[0].is_admin).toBe(false);
    await db.query(`insert into user_roles (user_id, role) values ($1, 'admin')`, [alice]);
    const after = await as(db, "authenticated", alice, (tx) => tx.query<{ is_admin: boolean }>(`select is_admin()`));
    expect(after.rows[0].is_admin).toBe(true);
    // Alice is now the only admin, so her role can't be removed (protect_last_admin).
    expect(await rejection(db.query(`delete from user_roles where user_id = $1`, [alice]))).toMatch(/last_admin/);
  });

  it("users cannot grant themselves the admin role", async () => {
    const message = await rejection(
      as(db, "authenticated", bob, (tx) => tx.query(`insert into user_roles (user_id, role) values ($1, 'admin')`, [bob])),
    );
    expect(message).toMatch(/permission denied/);
  });

  it("credit RPCs cannot be called by signed-in users", async () => {
    const message = await rejection(
      as(db, "authenticated", bob, (tx) =>
        tx.query(`select reserve_generation($1, 'campaign', 'key-12345678', 'gemini', 'm')`, [bob]),
      ),
    );
    expect(message).toMatch(/permission denied/);
    const refund = await rejection(
      as(db, "authenticated", bob, (tx) => tx.query(`select fail_generation(gen_random_uuid(), 'x', true)`)),
    );
    expect(refund).toMatch(/permission denied/);
  });

  it("audit logs are invisible to users", async () => {
    const message = await rejection(as(db, "authenticated", alice, (tx) => tx.query(`select * from admin_audit_logs`)));
    expect(message).toMatch(/permission denied/);
  });
});

describe("prompt templates", () => {
  it("system templates are visible; users cannot edit them", async () => {
    const r = await as(db, "authenticated", bob, (tx) => tx.query(`select id from prompt_templates where visibility = 'system'`));
    expect(r.rows.length).toBeGreaterThanOrEqual(10);
    const updated = await as(db, "authenticated", bob, (tx) =>
      tx.query(`update prompt_templates set title = 'hijacked' where visibility = 'system'`),
    );
    expect(updated.affectedRows).toBe(0);
  });

  it("users cannot publish templates as system templates", async () => {
    const message = await rejection(
      as(db, "authenticated", bob, (tx) =>
        tx.query(
          `insert into prompt_templates (user_id, title, category, template, visibility) values ($1, 't', 'social', 'x', 'system')`,
          [bob],
        ),
      ),
    );
    expect(message).toMatch(/row-level security|check constraint/);
  });
});

describe("plan limits", () => {
  it("blocks creating more brands than the plan allows", async () => {
    // Free plan allows one brand; Alice already has one.
    const message = await rejection(
      as(db, "authenticated", alice, (tx) => tx.query(`insert into brands (name) values ('Second brand')`)),
    );
    expect(message).toMatch(/plan_limit_brands/);
  });
});
