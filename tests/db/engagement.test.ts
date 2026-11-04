import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createTestDatabase, createUser, rejection } from "./harness";

/* Digest opt-in, pinned posts, the remix tree and the public status aggregates. */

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

async function post(owner: string) {
  const asset = (await db.query<{ id: string }>(`insert into generated_assets (user_id, asset_type, title, content) values ($1, 'campaign', 'A', '{}') returning id`, [owner])).rows[0].id;
  return (
    await as(db, "authenticated", owner, (tx) =>
      tx.query<{ id: string }>(`insert into community_posts (source_asset_id, kind, title, content) values ($1, 'campaign', 'Post', '{}') returning id`, [asset]),
    )
  ).rows[0].id;
}

describe("digest opt-in", () => {
  it("is off by default; users change only the opt-in, never the sent stamp", async () => {
    expect((await db.query<{ digest_opt_in: boolean }>(`select digest_opt_in from profiles where id = $1`, [alice])).rows[0].digest_opt_in).toBe(false);
    await asAlice((tx) => tx.query(`update profiles set digest_opt_in = true where id = $1`, [alice]));
    expect((await db.query<{ digest_opt_in: boolean }>(`select digest_opt_in from profiles where id = $1`, [alice])).rows[0].digest_opt_in).toBe(true);
    expect(await rejection(asAlice((tx) => tx.query(`update profiles set digest_sent_at = now() where id = $1`, [alice])))).toMatch(/permission denied/);
  });
});

describe("pinned posts", () => {
  it("authors pin up to three of their own posts", async () => {
    const ids = [await post(alice), await post(alice), await post(alice), await post(alice)];
    for (const id of ids.slice(0, 3)) await asAlice((tx) => tx.query(`update community_posts set pinned = true where id = $1`, [id]));
    expect(await rejection(asAlice((tx) => tx.query(`update community_posts set pinned = true where id = $1`, [ids[3]])))).toMatch(/pin_limit/);
    // Unpin one, then the fourth fits.
    await asAlice((tx) => tx.query(`update community_posts set pinned = false where id = $1`, [ids[0]]));
    await asAlice((tx) => tx.query(`update community_posts set pinned = true where id = $1`, [ids[3]]));
  });

  it("nobody pins someone else's post", async () => {
    const id = await post(alice);
    const r = await asBob((tx) => tx.query(`update community_posts set pinned = true where id = $1`, [id]));
    expect(r.rowCount).toBe(0);
  });
});

describe("remix tree", () => {
  const template = async (owner: string, visibility: string, source: string | null) =>
    (
      await as(db, "authenticated", owner, (tx) =>
        tx.query<{ id: string }>(
          `insert into prompt_templates (user_id, title, category, template, visibility, source_template_id) values ($1, $2, 'social', 'x', $3, $4) returning id`,
          [owner, `${visibility}-${Math.random()}`, visibility, source],
        ),
      )
    ).rows[0].id;

  it("returns the whole public lineage from any node, without private remixes", async () => {
    const root = await template(alice, "public", null);
    const child = await template(bob, "public", root);
    const grandchild = await template(alice, "public", child);
    await template(bob, "private", root);
    const tree = (await as(db, "anon", null, (tx) => tx.query<{ id: string; parent_id: string | null; depth: number }>(`select id, parent_id, depth from public.remix_tree($1)`, [grandchild]))).rows;
    expect(tree.map((n) => [n.id, n.depth])).toEqual([
      [root, 0],
      [child, 1],
      [grandchild, 2],
    ]);
    expect(tree[1].parent_id).toBe(root);
  });
});

describe("public status", () => {
  it("is readable anonymously and contains aggregates only", async () => {
    const s = (await as(db, "anon", null, (tx) => tx.query<{ s: Record<string, number> }>(`select public.public_status() as s`))).rows[0].s;
    expect(Object.keys(s).sort()).toEqual(["failed_24h", "jobs_24h", "members", "p50_ms_24h", "posts_7d", "succeeded_24h"]);
    expect(Number(s.members)).toBeGreaterThanOrEqual(2);
  });
});

describe("weekly digest content", () => {
  it("lists recent posts by people the member follows and open challenges; empty weeks give null", async () => {
    const { collectDigest } = await import("@/lib/email/digest");
    const carol = await createUser(db, "carol@example.com");
    // Carol follows nobody and there are no unread notifications yet, but the seeded challenge is open.
    const first = await collectDigest(db as never, carol, "tr");
    expect(first?.challenges[0]?.title).toBe("Retro gelecek");
    expect(first?.posts).toEqual([]);

    await as(db, "authenticated", carol, (tx) => tx.query(`insert into follows (followee_id) values ($1)`, [alice]));
    await post(alice);
    const digest = await collectDigest(db as never, carol, "en");
    expect(digest?.posts.length).toBeGreaterThan(0);
    expect(digest?.challenges[0]?.title).toBe("Retro future");

    await db.query(`update challenges set ends_at = now() - interval '1 second', starts_at = now() - interval '2 days'`);
    const dave = await createUser(db, "dave@example.com");
    expect(await collectDigest(db as never, dave, "en")).toBeNull();
  });
});
