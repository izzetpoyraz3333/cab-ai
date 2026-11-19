import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createTestDatabase, createUser, rejection } from "./harness";

/* Client feedback on share links, headline polls, brand guides and the campaign workflow stage. */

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
const anon = <T>(fn: Parameters<typeof as<T>>[3]) => as(db, "anon", null, fn);
const voter = (n: number) => n.toString(16).padStart(64, "0");

async function campaignAsset(owner: string) {
  return (await db.query<{ id: string }>(`insert into generated_assets (user_id, asset_type, title, content) values ($1, 'campaign', 'C', '{}') returning id`, [owner])).rows[0].id;
}

describe("share feedback", () => {
  it("visitors comment and approve through the link; the owner is notified and reads it", async () => {
    const asset = await campaignAsset(alice);
    const { token } = (await asAlice((tx) => tx.query<{ token: string }>(`insert into share_links (asset_id) values ($1) returning token`, [asset]))).rows[0];

    const add = (slide: number, kind: string, name: string, body: string) =>
      anon((tx) => tx.query<{ id: string | null }>(`select public.share_feedback_add($1, $2, $3, $4, $5) as id`, [token, slide, kind, name, body]));
    expect((await add(3, "comment", "Client", "Shorter headline please")).rows[0].id).toBeTruthy();
    expect((await add(1, "approval", "Client", "")).rows[0].id).toBeTruthy();
    expect(await rejection(add(9, "comment", "Client", "x"))).toMatch(/check constraint/);
    expect(await rejection(add(2, "comment", "Client", "   "))).toMatch(/check constraint/);
    expect((await anon((tx) => tx.query<{ id: string | null }>(`select public.share_feedback_add('0123', 1, 'comment', 'x', 'y') as id`))).rows[0].id).toBeNull();

    const list = (await anon((tx) => tx.query<{ kind: string; slide: number }>(`select kind, slide from public.share_feedback_list($1)`, [token]))).rows;
    expect(list).toEqual([
      { kind: "comment", slide: 3 },
      { kind: "approval", slide: 1 },
    ]);
    const types = (await db.query<{ type: string }>(`select type from notifications where user_id = $1 order by id`, [alice])).rows.map((r) => r.type);
    expect(types).toEqual(["share_comment", "share_approval"]);

    expect((await asAlice((tx) => tx.query(`select 1 from share_feedback`))).rows).toHaveLength(2);
    expect((await asBob((tx) => tx.query(`select 1 from share_feedback`))).rows).toHaveLength(0);
    expect(await rejection(anon((tx) => tx.query(`select * from share_feedback`)))).toMatch(/permission denied/);
    expect(await rejection(asBob((tx) => tx.query(`insert into share_feedback (token, slide, kind, author_name, body) values ($1, 1, 'comment', 'x', 'y')`, [token])))).toMatch(
      /permission denied/,
    );

    // Revoking the link removes its feedback.
    await asAlice((tx) => tx.query(`delete from share_links where token = $1`, [token]));
    expect((await db.query(`select 1 from share_feedback where token = $1`, [token])).rows).toHaveLength(0);
  });
});

describe("headline polls", () => {
  it("one vote per voter (changeable), live counts, closing stops voting", async () => {
    const asset = await campaignAsset(alice);
    const { token } = (
      await asAlice((tx) => tx.query<{ token: string }>(`insert into polls (asset_id, question, options) values ($1, 'Which headline?', '{A,B,C}') returning token`, [asset]))
    ).rows[0];
    const vote = (opt: number, v: number) => anon((tx) => tx.query<{ ok: boolean }>(`select public.poll_vote($1, $2, $3) as ok`, [token, opt, voter(v)]));
    expect((await vote(0, 1)).rows[0].ok).toBe(true);
    expect((await vote(1, 2)).rows[0].ok).toBe(true);
    expect((await vote(1, 1)).rows[0].ok).toBe(true); // voter 1 changes their mind
    expect((await vote(5, 3)).rows[0].ok).toBe(false);
    const poll = (await anon((tx) => tx.query<{ p: { counts: number[]; options: string[]; closed: boolean } }>(`select public.poll_public($1) as p`, [token])))
      .rows[0].p;
    expect(poll.options).toEqual(["A", "B", "C"]);
    expect(poll.counts).toEqual([0, 2, 0]);

    await asAlice((tx) => tx.query(`update polls set closed_at = now() where token = $1`, [token]));
    expect((await vote(2, 4)).rows[0].ok).toBe(false);
  });

  it("polls stay private to their owner and only on their own assets", async () => {
    const asset = await campaignAsset(alice);
    expect(await rejection(asBob((tx) => tx.query(`insert into polls (asset_id, question, options) values ($1, 'q', '{A,B}')`, [asset])))).toMatch(/row-level security/);
    expect(await rejection(asAlice((tx) => tx.query(`insert into polls (question, options) values ('q', '{A}')`)))).toMatch(/check constraint/);
    expect((await asBob((tx) => tx.query(`select 1 from polls`))).rows).toHaveLength(0);
    expect(await rejection(anon((tx) => tx.query(`select * from poll_votes`)))).toMatch(/permission denied/);
  });
});

describe("brand guides", () => {
  it("the owner shares a brand; anyone with the token reads it; others can't share it", async () => {
    const brand = (
      await asAlice((tx) =>
        tx.query<{ id: string }>(`insert into brands (name, brand_colors, forbidden_phrases, typography) values ('Nova', '{#112233}', '{cheap}', 'Inter') returning id`),
      )
    ).rows[0].id;
    expect(await rejection(asBob((tx) => tx.query(`insert into brand_guides (brand_id) values ($1)`, [brand])))).toMatch(/row-level security/);
    const { token } = (await asAlice((tx) => tx.query<{ token: string }>(`insert into brand_guides (brand_id) values ($1) returning token`, [brand]))).rows[0];
    const guide = (await anon((tx) => tx.query<{ g: Record<string, unknown> }>(`select public.brand_guide($1) as g`, [token]))).rows[0].g;
    expect(guide).toMatchObject({ name: "Nova", colors: ["#112233"], forbidden: ["cheap"], typography: "Inter", views: 1 });
    expect(JSON.stringify(guide)).not.toContain("@example.com");
    await asAlice((tx) => tx.query(`delete from brand_guides where token = $1`, [token]));
    expect((await anon((tx) => tx.query<{ g: unknown }>(`select public.brand_guide($1) as g`, [token]))).rows[0].g).toBeNull();
  });
});

describe("campaign workflow stage", () => {
  it("owners move their campaigns between stages; values are checked", async () => {
    const id = (
      await asAlice((tx) => tx.query<{ id: string }>(`insert into campaigns (title, objective, platform, input_data) values ('C', 'launch', 'x', '{}') returning id`))
    ).rows[0].id;
    await asAlice((tx) => tx.query(`update campaigns set workflow_stage = 'review' where id = $1`, [id]));
    expect(await rejection(asAlice((tx) => tx.query(`update campaigns set workflow_stage = 'shipped' where id = $1`, [id])))).toMatch(/check constraint/);
    expect((await asBob((tx) => tx.query(`update campaigns set workflow_stage = 'published' where id = $1`, [id]))).rowCount).toBe(0);
  });
});
