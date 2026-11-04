import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createTestDatabase, createUser, rejection } from "./harness";

let db: PGlite;
let alice: string;
let bob: string;
let shared: string;

beforeAll(async () => {
  db = await createTestDatabase();
  alice = await createUser(db, "alice@example.com");
  bob = await createUser(db, "bob@example.com");
  shared = (
    await as(db, "authenticated", bob, (tx) =>
      tx.query<{ id: string }>(`insert into prompt_templates (user_id, title, category, template, visibility) values ($1, 'Bob shares', 'social', 'x', 'public') returning id`, [bob]),
    )
  ).rows[0].id;
});

const asAlice = <T>(fn: Parameters<typeof as<T>>[3]) => as(db, "authenticated", alice, fn);
const asBob = <T>(fn: Parameters<typeof as<T>>[3]) => as(db, "authenticated", bob, fn);
const newCollection = async (isPublic: boolean) =>
  (await asAlice((tx) => tx.query<{ id: string }>(`insert into collections (title, is_public) values ('Ideas', $1) returning id`, [isPublic]))).rows[0].id;

describe("collections", () => {
  it("private collections and their items are only visible to their owner", async () => {
    const id = await newCollection(false);
    await asAlice((tx) => tx.query(`insert into collection_items (collection_id, target_type, target_id) values ($1, 'prompt', $2)`, [id, shared]));
    expect((await asBob((tx) => tx.query(`select 1 from collections where id = $1`, [id]))).rows).toHaveLength(0);
    expect((await as(db, "anon", null, (tx) => tx.query(`select 1 from collection_items where collection_id = $1`, [id]))).rows).toHaveLength(0);
    expect((await asAlice((tx) => tx.query(`select item_count from collections where id = $1`, [id]))).rows[0]).toEqual({ item_count: 1 });
  });

  it("public collections are readable by everyone", async () => {
    const id = await newCollection(true);
    await asAlice((tx) => tx.query(`insert into collection_items (collection_id, target_type, target_id) values ($1, 'prompt', $2)`, [id, shared]));
    const items = await as(db, "anon", null, (tx) => tx.query(`select target_id from collection_items where collection_id = $1`, [id]));
    expect(items.rows).toEqual([{ target_id: shared }]);
  });

  it("nobody can add to someone else's collection or save private content", async () => {
    const id = await newCollection(true);
    expect(await rejection(asBob((tx) => tx.query(`insert into collection_items (collection_id, target_type, target_id) values ($1, 'prompt', $2)`, [id, shared])))).toMatch(
      /row-level security/,
    );
    const priv = (
      await asBob((tx) => tx.query<{ id: string }>(`insert into prompt_templates (user_id, title, category, template) values ($1, 'Secret', 'social', 'x') returning id`, [bob]))
    ).rows[0].id;
    expect(await rejection(asAlice((tx) => tx.query(`insert into collection_items (collection_id, target_type, target_id) values ($1, 'prompt', $2)`, [id, priv])))).toMatch(
      /row-level security/,
    );
    expect(await rejection(asAlice((tx) => tx.query(`update collections set item_count = 99 where id = $1`, [id])))).toMatch(/permission denied/);
  });

  it("removing items keeps the count right; deleting a collection removes its items", async () => {
    const id = await newCollection(false);
    await asAlice((tx) => tx.query(`insert into collection_items (collection_id, target_type, target_id) values ($1, 'prompt', $2)`, [id, shared]));
    await asAlice((tx) => tx.query(`delete from collection_items where collection_id = $1`, [id]));
    expect((await db.query<{ item_count: number }>(`select item_count from collections where id = $1`, [id])).rows[0].item_count).toBe(0);
    await asAlice((tx) => tx.query(`insert into collection_items (collection_id, target_type, target_id) values ($1, 'prompt', $2)`, [id, shared]));
    await asAlice((tx) => tx.query(`delete from collections where id = $1`, [id]));
    expect((await db.query(`select 1 from collection_items where collection_id = $1`, [id])).rows).toHaveLength(0);
  });

  it("limits collections per user", async () => {
    const carol = await createUser(db, "carol@example.com");
    for (let i = 0; i < 50; i++) await db.query(`insert into collections (user_id, title) values ($1, $2)`, [carol, `c${i}`]);
    expect(await rejection(db.query(`insert into collections (user_id, title) values ($1, 'one too many')`, [carol]))).toMatch(/collection_limit/);
  });
});
