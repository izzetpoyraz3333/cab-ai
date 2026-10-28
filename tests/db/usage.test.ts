import { beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, createTestDatabase, createUser, rejection } from "./harness";

type Reservation = { job_id: string; status: string; units: number; replayed: boolean; output_asset_id: string | null };

let db: PGlite;
let user: string;

async function reserve(key: string, feature = "campaign", userId = user) {
  const r = await as(db, "service_role", null, (tx) =>
    tx.query<{ r: Reservation }>(
      `select reserve_generation($1, $2, $3, 'gemini', 'gemini-test', '{}'::jsonb) as r`,
      [userId, feature, key],
    ),
  );
  return r.rows[0].r;
}

async function used(userId = user) {
  const r = await as(db, "authenticated", userId, (tx) =>
    tx.query<{ u: { used: number; monthly_credits: number } }>(`select get_my_usage() as u`),
  );
  return r.rows[0].u;
}

async function complete(jobId: string, extra: { projectId?: string } = {}) {
  const r = await as(db, "service_role", null, (tx) =>
    tx.query<{ id: string }>(
      `select complete_generation($1, 'campaign', 'Title', '{"a":1}'::jsonb, 'search', '{}'::jsonb, $2) as id`,
      [jobId, extra.projectId ?? null],
    ),
  );
  return r.rows[0].id;
}

async function fail(jobId: string, refund = true) {
  await as(db, "service_role", null, (tx) => tx.query(`select fail_generation($1, 'provider_timeout', $2)`, [jobId, refund]));
}

beforeEach(async () => {
  db = await createTestDatabase();
  user = await createUser(db, "maker@example.com");
});

describe("reserve → complete", () => {
  it("debits the feature cost from the monthly allowance and saves the asset", async () => {
    const job = await reserve("req-0000001");
    expect(job).toMatchObject({ status: "running", units: 5, replayed: false });
    expect((await used()).used).toBe(5);

    const assetId = await complete(job.job_id);
    const asset = await as(db, "authenticated", user, (tx) =>
      tx.query<{ user_id: string; provider: string }>(`select user_id, provider from generated_assets where id = $1`, [assetId]),
    );
    expect(asset.rows[0]).toEqual({ user_id: user, provider: "gemini" });
    expect((await used()).used).toBe(5);
  });

  it("uses the server-side cost from ai_features, not the caller", async () => {
    const job = await reserve("req-visual-1", "visual_prompt");
    expect(job.units).toBe(2);
  });

  it("rejects completing a job twice", async () => {
    const job = await reserve("req-0000002");
    await complete(job.job_id);
    expect(await rejection(complete(job.job_id))).toMatch(/job_not_running/);
  });

  it("refuses to attach the asset to another user's project", async () => {
    const other = await createUser(db, "other@example.com");
    const project = await as(db, "authenticated", other, async (tx) => {
      const r = await tx.query<{ id: string }>(`insert into projects (title) values ('Theirs') returning id`);
      return r.rows[0].id;
    });
    const job = await reserve("req-0000003");
    expect(await rejection(complete(job.job_id, { projectId: project }))).toMatch(/invalid_project/);
  });
});

describe("failure and refunds", () => {
  it("refunds a failed generation exactly once", async () => {
    const job = await reserve("req-fail-01");
    await fail(job.job_id);
    await fail(job.job_id); // repeated failure report must not double-refund
    expect((await used()).used).toBe(0);
    const ledger = await db.query(`select event_type, units from usage_ledger where job_id = $1 order by id`, [job.job_id]);
    expect(ledger.rows).toEqual([
      { event_type: "reserve", units: 5 },
      { event_type: "release", units: -5 },
    ]);
  });

  it("can fail without refunding when policy says the charge stands", async () => {
    const job = await reserve("req-fail-02");
    await fail(job.job_id, false);
    expect((await used()).used).toBe(5);
  });

  it("expires stale running jobs and refunds them on the next reservation", async () => {
    const job = await reserve("req-stale-1");
    await db.query(`update generation_jobs set created_at = now() - interval '11 minutes' where id = $1`, [job.job_id]);
    await reserve("req-stale-2");
    const r = await db.query<{ status: string; error_code: string }>(`select status, error_code from generation_jobs where id = $1`, [job.job_id]);
    expect(r.rows[0]).toEqual({ status: "failed", error_code: "expired" });
    expect((await used()).used).toBe(5);
  });
});

describe("idempotency", () => {
  it("replays the same job for a retried request without charging again", async () => {
    const first = await reserve("req-retry-1");
    const second = await reserve("req-retry-1");
    expect(second).toMatchObject({ job_id: first.job_id, replayed: true });
    expect((await used()).used).toBe(5);
  });

  it("returns the saved asset id when replaying a completed job", async () => {
    const job = await reserve("req-retry-2");
    const assetId = await complete(job.job_id);
    const replay = await reserve("req-retry-2");
    expect(replay).toMatchObject({ status: "succeeded", output_asset_id: assetId, replayed: true });
  });
});

describe("limits", () => {
  it("enforces the monthly quota", async () => {
    // Free plan = 50 credits = 10 campaigns at 5 credits. Complete jobs to stay under the concurrency cap,
    // and backdate them to stay under the per-minute rate limit.
    for (let i = 0; i < 10; i++) {
      const job = await reserve(`req-quota-${i.toString().padStart(2, "0")}`);
      await complete(job.job_id);
      await db.query(`update generation_jobs set created_at = now() - interval '2 minutes' where id = $1`, [job.job_id]);
    }
    expect((await used()).used).toBe(50);
    expect(await rejection(reserve("req-quota-xx"))).toMatch(/quota_exceeded/);
  });

  it("limits concurrent running generations", async () => {
    await reserve("req-conc-01");
    await reserve("req-conc-02");
    await reserve("req-conc-03");
    expect(await rejection(reserve("req-conc-04"))).toMatch(/too_many_concurrent/);
  });

  it("rate-limits bursts of requests", async () => {
    for (let i = 0; i < 10; i++) {
      const job = await reserve(`req-burst-${i.toString().padStart(2, "0")}`, "assistant");
      await complete(job.job_id);
    }
    expect(await rejection(reserve("req-burst-xx", "assistant"))).toMatch(/rate_limited/);
  });

  it("blocks suspended accounts", async () => {
    await db.query(`update profiles set is_suspended = true where id = $1`, [user]);
    expect(await rejection(reserve("req-susp-01"))).toMatch(/account_suspended/);
  });

  it("blocks disabled features", async () => {
    await db.query(`update ai_features set enabled = false where id = 'campaign'`);
    expect(await rejection(reserve("req-disabled"))).toMatch(/feature_unavailable/);
  });

  // PGlite is single-connection, so this checks the quota arithmetic at the boundary; the
  // cross-connection guarantee comes from `select ... for update` on the profile row.
  it("allows only one of two reservations competing for the last credits", async () => {
    // Leave room for exactly one more campaign (45 used of 50).
    await db.query(
      `insert into usage_ledger (user_id, event_type, units, period, idempotency_key) values ($1, 'adjustment', 45, current_usage_period(), 'seed')`,
      [user],
    );
    const results = await Promise.allSettled([reserve("req-race-01"), reserve("req-race-02")]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await used()).used).toBe(50);
  });
});

describe("admin summary", () => {
  it("aggregates jobs for the service role only", async () => {
    const job = await reserve("req-admin-1");
    await fail(job.job_id);
    const r = await as(db, "service_role", null, (tx) =>
      tx.query<{ s: { total_jobs: number; failed: number } }>(`select admin_usage_summary(30) as s`),
    );
    expect(r.rows[0].s).toMatchObject({ total_jobs: 1, failed: 1 });
    expect(await rejection(as(db, "authenticated", user, (tx) => tx.query(`select admin_usage_summary(30)`)))).toMatch(
      /permission denied/,
    );
  });
});
