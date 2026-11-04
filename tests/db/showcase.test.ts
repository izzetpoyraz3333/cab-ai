import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createTestDatabase, createUser, rejection } from "./harness";

/* Presentation links (share_links + shared_campaign) and community challenges. */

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
// Assets are written by the service role in the app (generation pipeline), so insert directly.
const newAsset = async (owner: string, type = "campaign", brand: string | null = null) =>
  (
    await db.query<{ id: string }>(
      `insert into generated_assets (user_id, asset_type, title, content, brand_id) values ($1, $2, 'Launch', '{"summary":"s"}', $3) returning id`,
      [owner, type, brand],
    )
  ).rows[0].id;

describe("share links", () => {
  it("an owner can share their campaign; anyone with the token reads only the public fields", async () => {
    const brand = (
      await asAlice((tx) =>
        tx.query<{ id: string }>(`insert into brands (name, brand_colors, forbidden_phrases) values ('Nova', '{#112233}', '{secret phrase}') returning id`),
      )
    ).rows[0].id;
    const asset = await newAsset(alice, "campaign", brand);
    const { token } = (await asAlice((tx) => tx.query<{ token: string }>(`insert into share_links (asset_id) values ($1) returning token`, [asset]))).rows[0];
    expect(token).toMatch(/^[0-9a-f]{32}$/);

    const read = async () =>
      (await as(db, "anon", null, (tx) => tx.query<{ r: Record<string, unknown> | null }>(`select public.shared_campaign($1) as r`, [token]))).rows[0].r;
    const first = await read();
    expect(first).toMatchObject({ title: "Launch", content: { summary: "s" }, brand: { name: "Nova", colors: ["#112233"] }, views: 1 });
    expect(JSON.stringify(first)).not.toContain("secret phrase");
    expect(JSON.stringify(first)).not.toContain("@example.com");
    expect((await read())?.views).toBe(2);
  });

  it("only campaigns, only your own, and links can't be read or listed by others", async () => {
    const note = await newAsset(alice, "assistant_note");
    expect(await rejection(asAlice((tx) => tx.query(`insert into share_links (asset_id) values ($1)`, [note])))).toMatch(/row-level security/);
    const mine = await newAsset(alice);
    expect(await rejection(asBob((tx) => tx.query(`insert into share_links (asset_id) values ($1)`, [mine])))).toMatch(/row-level security/);
    expect(await rejection(asAlice((tx) => tx.query(`insert into share_links (asset_id, token) values ($1, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')`, [mine])))).toMatch(
      /permission denied/,
    );
    await asAlice((tx) => tx.query(`insert into share_links (asset_id) values ($1)`, [mine]));
    expect((await asBob((tx) => tx.query(`select token from share_links`))).rows).toHaveLength(0);
    expect(await rejection(as(db, "anon", null, (tx) => tx.query(`select token from share_links`)))).toMatch(/permission denied/);
    expect(await rejection(asAlice((tx) => tx.query(`update share_links set view_count = 0`)))).toMatch(/permission denied/);
  });

  it("revoking, deleting the asset or suspending the author ends the link; bad tokens return null", async () => {
    const asset = await newAsset(alice);
    const { token } = (await asAlice((tx) => tx.query<{ token: string }>(`insert into share_links (asset_id) values ($1) returning token`, [asset]))).rows[0];
    const read = async (t: string) => (await as(db, "anon", null, (tx) => tx.query<{ r: unknown }>(`select public.shared_campaign($1) as r`, [t]))).rows[0].r;
    expect(await read(token)).not.toBeNull();
    expect(await read("x' or 1=1 --")).toBeNull();

    await db.query(`update profiles set is_suspended = true where id = $1`, [alice]);
    expect(await read(token)).toBeNull();
    await db.query(`update profiles set is_suspended = false where id = $1`, [alice]);

    await asAlice((tx) => tx.query(`delete from share_links where token = $1`, [token]));
    expect(await read(token)).toBeNull();

    const other = await newAsset(alice);
    const second = (await asAlice((tx) => tx.query<{ token: string }>(`insert into share_links (asset_id) values ($1) returning token`, [other]))).rows[0].token;
    await asAlice((tx) => tx.query(`delete from generated_assets where id = $1`, [other]));
    expect(await read(second)).toBeNull();
  });
});

describe("challenges", () => {
  const openChallenge = async (kind = "any") =>
    (
      await db.query<{ id: string }>(
        `insert into challenges (title_en, title_tr, body_en, body_tr, kind, starts_at, ends_at)
         values ('Theme', 'Tema', 'A brief for the test', 'Test için bir brief', $1, now() - interval '1 day', now() + interval '6 days') returning id`,
        [kind],
      )
    ).rows[0].id;
  const enter = (owner: string, asset: string, challenge: string, kind = "campaign") =>
    as(db, "authenticated", owner, (tx) =>
      tx.query<{ id: string }>(
        `insert into community_posts (source_asset_id, kind, title, content, challenge_id) values ($1, $2, 'Entry', '{}', $3) returning id`,
        [asset, kind, challenge],
      ),
    );

  it("the first challenge is seeded and open, and everyone can read challenges", async () => {
    const rows = (await as(db, "anon", null, (tx) => tx.query<{ open: boolean }>(`select now() between starts_at and ends_at as open from challenges`))).rows;
    expect(rows.some((r) => r.open)).toBe(true);
    expect(await rejection(asAlice((tx) => tx.query(`insert into challenges (title_en, title_tr, body_en, body_tr, starts_at, ends_at) values ('a','b','c','d', now(), now())`)))).toMatch(
      /permission denied/,
    );
  });

  it("members enter an open challenge once, with a matching format", async () => {
    const challenge = await openChallenge("campaign");
    await enter(alice, await newAsset(alice), challenge);
    expect(await rejection(enter(alice, await newAsset(alice), challenge))).toMatch(/duplicate key/);
    const scene = await newAsset(bob, "scene_3d");
    expect(await rejection(enter(bob, scene, challenge, "scene_3d"))).toMatch(/challenge_kind/);
    await enter(bob, await newAsset(bob), challenge);
    const entries = (await as(db, "anon", null, (tx) => tx.query(`select 1 from community_posts where challenge_id = $1`, [challenge]))).rows;
    expect(entries).toHaveLength(2);
  });

  it("closed or future challenges refuse entries, and an entry can't be moved", async () => {
    const closed = (
      await db.query<{ id: string }>(
        `insert into challenges (title_en, title_tr, body_en, body_tr, starts_at, ends_at)
         values ('Old', 'Eski', 'A brief for the test', 'Test için bir brief', now() - interval '10 days', now() - interval '1 day') returning id`,
      )
    ).rows[0].id;
    expect(await rejection(enter(alice, await newAsset(alice), closed))).toMatch(/challenge_closed/);
    const post = (await enter(alice, await newAsset(alice), await openChallenge())).rows[0].id;
    expect(await rejection(asAlice((tx) => tx.query(`update community_posts set challenge_id = $1 where id = $2`, [closed, post])))).toMatch(/permission denied/);
  });
});
