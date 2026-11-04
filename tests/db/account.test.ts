import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createTestDatabase, createUser, rejection } from "./harness";

/* Account deletion: everything the user owns goes, other people's data stays consistent. */

let db: PGlite;
beforeAll(async () => {
  db = await createTestDatabase();
});

const count = async (sql: string, params: unknown[]) => (await db.query<{ n: number }>(`select count(*)::int as n from ${sql}`, params)).rows[0].n;

describe("deleting an account", () => {
  it("removes all of the user's data and keeps others' counters right", async () => {
    const leaving = await createUser(db, "leaving@example.com");
    const staying = await createUser(db, "staying@example.com");

    // Staying user shares a prompt; leaving user likes it, comments, follows and saves a copy.
    const shared = (
      await as(db, "authenticated", staying, (tx) =>
        tx.query<{ id: string }>(`insert into prompt_templates (user_id, title, category, template, visibility) values ($1, 'Shared', 'social', 'x', 'public') returning id`, [staying]),
      )
    ).rows[0].id;
    await as(db, "authenticated", leaving, async (tx) => {
      await tx.query(`insert into brands (name) values ('Mine')`);
      await tx.query(`insert into projects (title) values ('Mine')`);
      await tx.query(`insert into prompt_likes (template_id) values ($1)`, [shared]);
      await tx.query(`insert into comments (target_type, target_id, body) values ('prompt', $1, 'hi')`, [shared]);
      await tx.query(`insert into follows (followee_id) values ($1)`, [staying]);
      await tx.query(
        `insert into prompt_templates (user_id, title, category, template, source_template_id) values ($1, 'Copy', 'social', 'x', $2)`,
        [leaving, shared],
      );
    });
    const before = await db.query<{ like_count: number; comment_count: number; fork_count: number }>(
      `select like_count, comment_count, fork_count from prompt_templates where id = $1`,
      [shared],
    );
    expect(before.rows[0]).toEqual({ like_count: 1, comment_count: 1, fork_count: 1 });

    await db.query(`delete from auth.users where id = $1`, [leaving]);

    for (const table of ["profiles where id = $1", "brands where user_id = $1", "projects where user_id = $1", "prompt_templates where user_id = $1", "comments where user_id = $1", "prompt_likes where user_id = $1", "follows where follower_id = $1", "notifications where actor_id = $1"]) {
      expect(await count(table, [leaving])).toBe(0);
    }
    const after = await db.query<{ like_count: number; comment_count: number }>(`select like_count, comment_count from prompt_templates where id = $1`, [shared]);
    expect(after.rows[0]).toEqual({ like_count: 0, comment_count: 0 });
    const staysProfile = await db.query<{ follower_count: number }>(`select follower_count from profiles where id = $1`, [staying]);
    expect(staysProfile.rows[0].follower_count).toBe(0);
  });

  it("the last administrator can't be deleted", async () => {
    const onlyAdmin = await createUser(db, "only-admin@example.com");
    await db.query(`delete from user_roles`);
    await db.query(`insert into user_roles (user_id, role) values ($1, 'admin')`, [onlyAdmin]);
    expect(await rejection(db.query(`delete from auth.users where id = $1`, [onlyAdmin]))).toMatch(/last/i);
    expect(await count("auth.users where id = $1", [onlyAdmin])).toBe(1);
  });
});

describe("uploaded files", () => {
  it("request roles can't set file names; the public card shows the uploaded photo", async () => {
    const u = await createUser(db, "avatar@example.com");
    expect(await rejection(as(db, "authenticated", u, (tx) => tx.query(`update profiles set avatar_file = 'x.webp' where id = $1`, [u])))).toMatch(
      /permission denied/,
    );
    const brand = (await as(db, "authenticated", u, (tx) => tx.query<{ id: string }>(`insert into brands (name) values ('B') returning id`))).rows[0].id;
    expect(await rejection(as(db, "authenticated", u, (tx) => tx.query(`update brands set logo_file = 'x.webp' where id = $1`, [brand])))).toMatch(
      /permission denied/,
    );
    // Only generated names are accepted, so no path can be smuggled in.
    expect(await rejection(db.query(`update profiles set avatar_file = '../../etc/passwd' where id = $1`, [u]))).toMatch(/check/);

    const file = "0123456789abcdef0123456789abcdef.webp";
    await db.query(`update profiles set avatar_file = $1 where id = $2`, [file, u]);
    const card = await as(db, "anon", null, (tx) => tx.query<{ avatar_url: string }>(`select avatar_url from profile_cards where id = $1`, [u]));
    expect(card.rows[0].avatar_url).toBe(`/media/avatars/${file}`);
  });
});
