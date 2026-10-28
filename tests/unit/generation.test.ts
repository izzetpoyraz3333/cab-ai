import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { GenerationError } from "@/lib/ai/errors";
import type { TextProvider } from "@/lib/ai/types";

/*
 * Orchestrator tests with a mocked provider and a mocked database.
 * These prove the reserve → generate → complete/fail sequencing and refund policy.
 * The SQL behind the RPCs is tested for real in tests/db (PGlite).
 */

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  generateStructured: vi.fn(),
  flags: { provider: true },
}));
const { query, generateStructured } = mocks;

vi.mock("@/lib/db", () => ({
  asService: (fn: (tx: { query: typeof mocks.query }) => unknown) => fn({ query: mocks.query }),
  pgErrorMessage: (error: unknown) => (error instanceof Error ? error.message : String(error)),
}));

vi.mock("@/lib/ai/provider", async () => {
  const { GenerationError: Err } = await import("@/lib/ai/errors");
  return {
    getTextProvider: (): TextProvider => {
      if (!mocks.flags.provider) throw new Err("ai_not_configured");
      return { id: "fake", model: "fake-1", generateStructured: mocks.generateStructured };
    },
  };
});

const { runGeneration } = await import("@/lib/usage/generation");

const JOB = "11111111-1111-4111-8111-111111111111";
const ASSET = "22222222-2222-4222-8222-222222222222";
const reservation = (over: Record<string, unknown> = {}) => ({
  rows: [{ r: { job_id: JOB, status: "running", units: 5, replayed: false, output_asset_id: null, error_code: null, ...over } }],
  rowCount: 1,
});
const rows = (r: unknown[]) => ({ rows: r, rowCount: r.length });
/** Name of the SQL function each query called, in order. */
const calls = () => query.mock.calls.map(([sql]) => /public\.(\w+)/.exec(sql as string)?.[1]);

const options = {
  userId: "33333333-3333-4333-8333-333333333333",
  feature: "campaign" as const,
  idempotencyKey: "key-123456",
  generate: (p: TextProvider) => p.generateStructured({ system: "s", prompt: "p", schema: z.object({ a: z.number() }) }),
  toAsset: (data: { a: number }) => ({ assetType: "campaign" as const, title: "t", content: data, searchText: "" }),
};

beforeEach(() => {
  query.mockReset();
  generateStructured.mockReset();
  mocks.flags.provider = true;
});

describe("runGeneration", () => {
  it("reserves, generates and completes", async () => {
    query.mockResolvedValueOnce(reservation()).mockResolvedValueOnce(rows([{ id: ASSET }]));
    generateStructured.mockResolvedValue({ data: { a: 1 }, provider: "fake", model: "fake-1", usage: {}, attempts: 1 });

    const outcome = await runGeneration(options);

    expect(outcome).toMatchObject({ kind: "created", assetId: ASSET, units: 5 });
    expect(calls()).toEqual(["reserve_generation", "complete_generation"]);
    expect(query.mock.calls[0][1]).toEqual([options.userId, "campaign", "key-123456", "fake", "fake-1", "{}"]);
  });

  it("refunds when the provider fails", async () => {
    query.mockResolvedValueOnce(reservation()).mockResolvedValueOnce(rows([]));
    generateStructured.mockRejectedValue(new GenerationError("ai_timeout"));

    await expect(runGeneration(options)).rejects.toMatchObject({ code: "ai_timeout" });
    expect(calls().at(-1)).toBe("fail_generation");
    expect(query.mock.lastCall?.[1]).toEqual([JOB, "ai_timeout", true]);
  });

  it("treats unexpected crashes as internal errors and still refunds", async () => {
    query.mockResolvedValueOnce(reservation()).mockResolvedValueOnce(rows([]));
    generateStructured.mockRejectedValue(new Error("boom"));

    await expect(runGeneration(options)).rejects.toMatchObject({ code: "internal" });
    expect(query.mock.lastCall?.[1]).toEqual([JOB, "internal", true]);
  });

  it("surfaces quota errors from the database without calling the provider", async () => {
    query.mockRejectedValueOnce(new Error("quota_exceeded"));
    await expect(runGeneration(options)).rejects.toMatchObject({ code: "quota_exceeded", status: 402 });
    expect(generateStructured).not.toHaveBeenCalled();
  });

  it("does not charge when AI is not configured", async () => {
    mocks.flags.provider = false;
    await expect(runGeneration(options)).rejects.toMatchObject({ code: "ai_not_configured" });
    expect(query).not.toHaveBeenCalled();
  });

  it("fails safely when the database is unreachable", async () => {
    query.mockRejectedValueOnce(new Error("connect ECONNREFUSED"));
    await expect(runGeneration(options)).rejects.toBeInstanceOf(GenerationError);
    expect(generateStructured).not.toHaveBeenCalled();
  });

  it("replays a completed request without generating again", async () => {
    query
      .mockResolvedValueOnce(reservation({ replayed: true, status: "succeeded", output_asset_id: ASSET }))
      .mockResolvedValueOnce(rows([{ id: ASSET, content: { a: 1 }, campaign_id: null }]));

    const outcome = await runGeneration(options);
    expect(outcome).toMatchObject({ kind: "replayed", assetId: ASSET });
    expect(generateStructured).not.toHaveBeenCalled();
  });

  it("reports a duplicate in-flight request", async () => {
    query.mockResolvedValueOnce(reservation({ replayed: true, status: "running" }));
    await expect(runGeneration(options)).rejects.toMatchObject({ code: "already_in_progress", status: 409 });
  });
});
