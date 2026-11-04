import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createTestDatabase, createUser, rejection } from "./harness";

let db: PGlite;
let alice: string;
let bob: string;

beforeAll(async () => {
  db = await createTestDatabase();
  alice = await createUser(db, "alice@example.com");
  bob = await createUser(db, "bob@example.com");
});

const asAlice = <T>(fn: Parameters<typeof as<T>>[3]) => as(db, "authenticated", alice, fn);
const asBob = <T>(fn: Parameters<typeof as<T>>[3]) => as(db, "authenticated", bob, fn);
const asAnon = <T>(fn: Parameters<typeof as<T>>[3]) => as(db, "anon", null, fn);

async function publicTemplate(owner: string, title = "Shared") {
  const r = await as(db, "authenticated", owner, (tx) =>
    tx.query<{ id: string }>(
      `insert into prompt_templates (user_id, title, category, template, visibility) values ($1, $2, 'social', 'Write about {{topic}}', 'public') returning id`,
      [owner, title],
    ),
  );
  return r.rows[0].id;
}

async function asset(owner: string) {
  // Assets are created by the accounting functions in production; insert as owner here.
  const r = await db.query<{ id: string }>(
    `insert into generated_assets (user_id, asset_type, title, content) values ($1, 'visual_prompt', 'Coffee', '{"prompt":"p"}') returning id`,
    [owner],
  );
  return r.rows[0].id;
}

describe("public profiles", () => {
  it("every account gets a unique, valid username", async () => {
    const r = await db.query<{ username: string }>(`select username from profiles where id in ($1, $2)`, [alice, bob]);
    expect(r.rows).toHaveLength(2);
    for (const { username } of r.rows) expect(username).toMatch(/^[a-z0-9_]{3,24}$/);
    expect(new Set(r.rows.map((x) => x.username)).size).toBe(2);
  });

  it("profile cards are public but never expose email or plan", async () => {
    const r = await asAnon((tx) => tx.query(`select * from profile_cards where id = $1`, [alice]));
    expect(r.rows).toHaveLength(1);
    expect(Object.keys(r.rows[0] as object)).not.toContain("email");
    expect(Object.keys(r.rows[0] as object)).not.toContain("plan_id");
    expect(await rejection(asAnon((tx) => tx.query(`select email from profiles`)))).toMatch(/permission denied/);
  });

  it("users can change username and bio but not their follower counts", async () => {
    await asAlice((tx) => tx.query(`update profiles set username = 'alice_creates', bio = 'Hi' where id = $1`, [alice]));
    expect(await rejection(asAlice((tx) => tx.query(`update profiles set follower_count = 999 where id = $1`, [alice])))).toMatch(/permission denied/);
    expect(await rejection(asAlice((tx) => tx.query(`update profiles set username = 'Bad Name!' where id = $1`, [alice])))).toMatch(/check/);
    expect(await rejection(asBob((tx) => tx.query(`update profiles set username = 'alice_creates' where id = $1`, [bob])))).toMatch(/unique|duplicate/);
  });
});

describe("shared prompts", () => {
  it("public templates are readable by everyone; private ones only by their owner", async () => {
    const shared = await publicTemplate(alice);
    const priv = await asAlice((tx) =>
      tx.query<{ id: string }>(`insert into prompt_templates (user_id, title, category, template) values ($1, 'Mine', 'social', 'x') returning id`, [alice]),
    );
    const anon = await asAnon((tx) => tx.query(`select id from prompt_templates where id in ($1, $2)`, [shared, priv.rows[0].id]));
    expect(anon.rows).toEqual([{ id: shared }]);
    const pub = await db.query<{ published_at: string | null }>(`select published_at from prompt_templates where id = $1`, [shared]);
    expect(pub.rows[0].published_at).not.toBeNull();
  });

  it("likes update the counter once per user and notify the author", async () => {
    const id = await publicTemplate(alice, "Likeable");
    await asBob((tx) => tx.query(`insert into prompt_likes (template_id) values ($1)`, [id]));
    expect(await rejection(asBob((tx) => tx.query(`insert into prompt_likes (template_id) values ($1)`, [id])))).toMatch(/duplicate|unique/);
    const count = await db.query<{ like_count: number }>(`select like_count from prompt_templates where id = $1`, [id]);
    expect(count.rows[0].like_count).toBe(1);
    const notes = await asAlice((tx) => tx.query<{ type: string; actor_id: string }>(`select type, actor_id from notifications where target_id = $1`, [id]));
    expect(notes.rows).toEqual([{ type: "prompt_like", actor_id: bob }]);

    await asBob((tx) => tx.query(`delete from prompt_likes where template_id = $1`, [id]));
    expect((await db.query<{ like_count: number }>(`select like_count from prompt_templates where id = $1`, [id])).rows[0].like_count).toBe(0);
  });

  it("nobody can set counters, moderation fields or impersonate another author", async () => {
    const id = await publicTemplate(alice, "Protected");
    expect(await rejection(asAlice((tx) => tx.query(`update prompt_templates set like_count = 1000 where id = $1`, [id])))).toMatch(/permission denied/);
    expect(await rejection(asAlice((tx) => tx.query(`update prompt_templates set hidden_at = null where id = $1`, [id])))).toMatch(/permission denied/);
    expect(
      await rejection(asAlice((tx) => tx.query(`insert into prompt_templates (user_id, title, category, template, visibility) values ($1, 't', 'social', 'x', 'public')`, [bob]))),
    ).toMatch(/row-level security/);
    expect(
      await rejection(asAlice((tx) => tx.query(`insert into prompt_templates (user_id, title, category, template, visibility) values ($1, 't', 'social', 'x', 'system')`, [alice]))),
    ).toMatch(/row-level security/);
  });

  it("private templates can't be liked", async () => {
    const priv = await asAlice((tx) =>
      tx.query<{ id: string }>(`insert into prompt_templates (user_id, title, category, template) values ($1, 'Secret', 'social', 'x') returning id`, [alice]),
    );
    expect(await rejection(asBob((tx) => tx.query(`insert into prompt_likes (template_id) values ($1)`, [priv.rows[0].id])))).toMatch(/row-level security/);
  });

  it("forking copies into the forker's library, counts and notifies", async () => {
    const id = await publicTemplate(alice, "Forkable");
    await asBob((tx) =>
      tx.query(
        `insert into prompt_templates (user_id, title, category, template, source_template_id) select $1, title, category, template, id from prompt_templates where id = $2`,
        [bob, id],
      ),
    );
    expect((await db.query<{ fork_count: number }>(`select fork_count from prompt_templates where id = $1`, [id])).rows[0].fork_count).toBe(1);
    const notes = await asAlice((tx) => tx.query<{ type: string }>(`select type from notifications where target_id = $1`, [id]));
    expect(notes.rows.map((n) => n.type)).toContain("prompt_fork");
  });

  it("hidden templates and suspended authors disappear from public reads", async () => {
    const hidden = await publicTemplate(alice, "Hidden");
    await db.query(`update prompt_templates set hidden_at = now() where id = $1`, [hidden]);
    expect((await asAnon((tx) => tx.query(`select 1 from prompt_templates where id = $1`, [hidden]))).rows).toHaveLength(0);
    // The owner still sees their own content.
    expect((await asAlice((tx) => tx.query(`select 1 from prompt_templates where id = $1`, [hidden]))).rows).toHaveLength(1);

    const carol = await createUser(db, "carol@example.com");
    const carolTpl = await publicTemplate(carol, "By Carol");
    await db.query(`update profiles set is_suspended = true where id = $1`, [carol]);
    expect((await asAnon((tx) => tx.query(`select 1 from prompt_templates where id = $1`, [carolTpl]))).rows).toHaveLength(0);
    expect((await asAnon((tx) => tx.query(`select 1 from profile_cards where id = $1`, [carol]))).rows).toHaveLength(0);
  });

  it("new categories (3D, video) and curated 3D templates exist", async () => {
    const r = await db.query<{ n: number }>(`select count(*)::int as n from prompt_templates where visibility = 'system' and category in ('3d', 'video')`);
    expect(r.rows[0].n).toBeGreaterThanOrEqual(10);
  });
});

describe("showcase posts", () => {
  it("users can only publish their own assets", async () => {
    const mine = await asset(alice);
    const theirs = await asset(bob);
    await asAlice((tx) => tx.query(`insert into community_posts (source_asset_id, kind, title, content) values ($1, 'visual_prompt', 'My coffee', '{}')`, [mine]));
    expect(
      await rejection(asAlice((tx) => tx.query(`insert into community_posts (source_asset_id, kind, title, content) values ($1, 'visual_prompt', 'Stolen', '{}')`, [theirs]))),
    ).toMatch(/row-level security/);
    expect(await rejection(asAlice((tx) => tx.query(`insert into community_posts (source_asset_id, kind, title, content) values ($1, 'visual_prompt', 'Twice', '{}')`, [mine])))).toMatch(
      /duplicate|unique/,
    );
  });

  it("post likes and comments keep counters and notify the author", async () => {
    const src = await asset(alice);
    const post = (
      await asAlice((tx) =>
        tx.query<{ id: string }>(`insert into community_posts (source_asset_id, kind, title, content) values ($1, 'visual_prompt', 'Liked', '{}') returning id`, [src]),
      )
    ).rows[0].id;
    await asBob((tx) => tx.query(`insert into post_likes (post_id) values ($1)`, [post]));
    await asBob((tx) => tx.query(`insert into comments (target_type, target_id, body) values ('post', $1, 'Great work!')`, [post]));
    const p = await db.query<{ like_count: number; comment_count: number }>(`select like_count, comment_count from community_posts where id = $1`, [post]);
    expect(p.rows[0]).toEqual({ like_count: 1, comment_count: 1 });
    const types = (await asAlice((tx) => tx.query<{ type: string }>(`select type from notifications where target_id = $1 order by id`, [post]))).rows.map((r) => r.type);
    expect(types).toEqual(["post_like", "post_comment"]);
    // Anyone can read the comment; only its author can delete it.
    expect((await asAnon((tx) => tx.query(`select body from comments where target_id = $1`, [post]))).rows).toEqual([{ body: "Great work!" }]);
    const del = await asAlice((tx) => tx.query(`delete from comments where target_id = $1 returning id`, [post]));
    expect(del.rows).toHaveLength(0);
  });

  it("comments on hidden or private targets are refused; empty comments too", async () => {
    const priv = await asAlice((tx) =>
      tx.query<{ id: string }>(`insert into prompt_templates (user_id, title, category, template) values ($1, 'P', 'social', 'x') returning id`, [alice]),
    );
    expect(await rejection(asBob((tx) => tx.query(`insert into comments (target_type, target_id, body) values ('prompt', $1, 'hi')`, [priv.rows[0].id])))).toMatch(
      /row-level security/,
    );
    const shared = await publicTemplate(alice, "Commentable");
    expect(await rejection(asBob((tx) => tx.query(`insert into comments (target_type, target_id, body) values ('prompt', $1, '   ')`, [shared])))).toMatch(/check/);
  });
});

describe("follows and notifications", () => {
  it("follow counts both sides, notifies, and can't target yourself", async () => {
    await asBob((tx) => tx.query(`insert into follows (followee_id) values ($1)`, [alice]));
    const counts = await db.query<{ id: string; follower_count: number; following_count: number }>(
      `select id, follower_count, following_count from profiles where id in ($1, $2)`,
      [alice, bob],
    );
    const byId = Object.fromEntries(counts.rows.map((r) => [r.id, r]));
    expect(byId[alice].follower_count).toBe(1);
    expect(byId[bob].following_count).toBe(1);
    expect(await rejection(asAlice((tx) => tx.query(`insert into follows (followee_id) values ($1)`, [alice])))).toMatch(/check/);
  });

  it("notifications are private and can only be marked read", async () => {
    const mineForBob = await asBob((tx) => tx.query(`select 1 from notifications where user_id = $1`, [alice]));
    expect(mineForBob.rows).toHaveLength(0);
    await asAlice((tx) => tx.query(`update notifications set read_at = now() where user_id = $1`, [alice]));
    expect(await rejection(asAlice((tx) => tx.query(`update notifications set type = 'follow'`)))).toMatch(/permission denied/);
    expect(await rejection(asAlice((tx) => tx.query(`insert into notifications (user_id, type) values ($1, 'follow')`, [bob])))).toMatch(/permission denied/);
  });

  it("reports can be filed once per target and are not readable by users", async () => {
    const id = await publicTemplate(alice, "Reported");
    await asBob((tx) => tx.query(`insert into reports (target_type, target_id, reason) values ('prompt', $1, 'spam')`, [id]));
    expect(await rejection(asBob((tx) => tx.query(`insert into reports (target_type, target_id, reason) values ('prompt', $1, 'spam')`, [id])))).toMatch(/duplicate|unique/);
    expect(await rejection(asBob((tx) => tx.query(`select * from reports`)))).toMatch(/permission denied/);
  });
});

describe("trending", () => {
  it("counts recent likes for anyone without revealing who liked", async () => {
    const id = await publicTemplate(alice, "Trending");
    await asBob((tx) => tx.query(`insert into prompt_likes (template_id) values ($1)`, [id]));
    const r = await asAnon((tx) => tx.query<{ likes: number }>(`select likes from recent_like_counts('prompt', 7) where target_id = $1`, [id]));
    expect(r.rows).toEqual([{ likes: 1 }]);
    expect(await rejection(asAnon((tx) => tx.query(`select * from prompt_likes`)))).toMatch(/permission denied/);
  });
});
