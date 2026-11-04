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

describe("content calendar", () => {
  it("entries are private to their owner", async () => {
    await asAlice((tx) => tx.query(`insert into calendar_entries (scheduled_on, platform, title) values ('2026-11-05', 'instagram', 'Launch post')`));
    expect((await asAlice((tx) => tx.query(`select title from calendar_entries`))).rows).toEqual([{ title: "Launch post" }]);
    expect((await asBob((tx) => tx.query(`select 1 from calendar_entries`))).rows).toHaveLength(0);
    expect(await rejection(as(db, "anon", null, (tx) => tx.query(`select 1 from calendar_entries`)))).toMatch(/permission denied/);
  });

  it("can only link your own library items and projects", async () => {
    const bobsAsset = (
      await db.query<{ id: string }>(`insert into generated_assets (user_id, asset_type, title, content) values ($1, 'campaign', 'Bob', '{}') returning id`, [bob])
    ).rows[0].id;
    expect(
      await rejection(asAlice((tx) => tx.query(`insert into calendar_entries (scheduled_on, platform, title, asset_id) values ('2026-11-06', 'x', 'Steal', $1)`, [bobsAsset]))),
    ).toMatch(/row-level security/);
  });

  it("rejects invalid dates, statuses and empty titles", async () => {
    for (const [day, status, title] of [["1900-01-01", "planned", "Old"], ["2026-11-07", "done", "Bad status"], ["2026-11-07", "planned", "   "]]) {
      expect(await rejection(asAlice((tx) => tx.query(`insert into calendar_entries (scheduled_on, platform, title, status) values ($1, 'x', $3, $2)`, [day, status, title])))).toMatch(
        /check/,
      );
    }
  });

  it("new AI features and the brand-check asset type exist", async () => {
    const f = await db.query<{ id: string }>(`select id from ai_features where id in ('brand_check', 'campaign_translate') order by id`);
    expect(f.rows.map((r) => r.id)).toEqual(["brand_check", "campaign_translate"]);
    await db.query(`insert into generated_assets (user_id, asset_type, title, content) values ($1, 'brand_check', 'Check', '{}')`, [alice]);
  });
});
