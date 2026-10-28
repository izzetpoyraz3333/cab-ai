import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { GenerationError } from "@/lib/ai/errors";
import type { TextProvider } from "@/lib/ai/types";

/*
 * Orchestrator tests with a mocked provider and a mocked service-role client.
 * These prove the reserve → generate → complete/fail sequencing and refund policy.
 * The SQL behind the RPCs is tested for real in tests/db (PGlite).
 */

const mocks = vi.hoisted(() => {
  const rpc = vi.fn();
  const maybeSingle = vi.fn();
  const generateStructured = vi.fn();
  return {
    rpc,
    maybeSingle,
    generateStructured,
    flags: { serviceRole: true, provider: true },
    adminClient: { rpc, from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle }) }) }) }) },
  };
});
const { rpc, maybeSingle, generateStructured } = mocks;

vi.mock("@/lib/supabase/admin", () => {
  class ServiceRoleNotConfiguredError extends Error {}
  return {
    ServiceRoleNotConfiguredError,
    createAdminClient: () => {
      if (!mocks.flags.serviceRole) throw new ServiceRoleNotConfiguredError();
      return mocks.adminClient;
    },
  };
});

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
  data: { job_id: JOB, status: "running", units: 5, replayed: false, output_asset_id: null, error_code: null, ...over },
  error: null,
});

const options = {
  userId: "33333333-3333-4333-8333-333333333333",
  feature: "campaign" as const,
  idempotencyKey: "key-123456",
  generate: (p: TextProvider) => p.generateStructured({ system: "s", prompt: "p", schema: z.object({ a: z.number() }) }),
  toAsset: (data: { a: number }) => ({ assetType: "campaign" as const, title: "t", content: data, searchText: "" }),
};

beforeEach(() => {
  rpc.mockReset();
  maybeSingle.mockReset();
  generateStructured.mockReset();
  mocks.flags.provider = true;
  mocks.flags.serviceRole = true;
});

describe("runGeneration", () => {
  it("reserves, generates and completes", async () => {
    rpc.mockResolvedValueOnce(reservation()).mockResolvedValueOnce({ data: ASSET, error: null });
    generateStructured.mockResolvedValue({ data: { a: 1 }, provider: "fake", model: "fake-1", usage: {}, attempts: 1 });

    const outcome = await runGeneration(options);

    expect(outcome).toMatchObject({ kind: "created", assetId: ASSET, units: 5 });
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(["reserve_generation", "complete_generation"]);
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_user_id: options.userId, p_feature: "campaign", p_idempotency_key: "key-123456" });
  });

  it("refunds when the provider fails", async () => {
    rpc.mockResolvedValueOnce(reservation()).mockResolvedValueOnce({ data: null, error: null });
    generateStructured.mockRejectedValue(new GenerationError("ai_timeout"));

    await expect(runGeneration(options)).rejects.toMatchObject({ code: "ai_timeout" });
    expect(rpc).toHaveBeenLastCalledWith("fail_generation", { p_job_id: JOB, p_error_code: "ai_timeout", p_refund: true });
  });

  it("treats unexpected crashes as internal errors and still refunds", async () => {
    rpc.mockResolvedValueOnce(reservation()).mockResolvedValueOnce({ data: null, error: null });
    generateStructured.mockRejectedValue(new Error("boom"));

    await expect(runGeneration(options)).rejects.toMatchObject({ code: "internal" });
    expect(rpc).toHaveBeenLastCalledWith("fail_generation", expect.objectContaining({ p_refund: true }));
  });

  it("surfaces quota errors from the database without calling the provider", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "quota_exceeded", code: "P0001" } });
    await expect(runGeneration(options)).rejects.toMatchObject({ code: "quota_exceeded", status: 402 });
    expect(generateStructured).not.toHaveBeenCalled();
  });

  it("does not charge when AI is not configured", async () => {
    mocks.flags.provider = false;
    await expect(runGeneration(options)).rejects.toMatchObject({ code: "ai_not_configured" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("does not charge when accounting is not configured", async () => {
    mocks.flags.serviceRole = false;
    await expect(runGeneration(options)).rejects.toMatchObject({ code: "accounting_unavailable" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("replays a completed request without generating again", async () => {
    rpc.mockResolvedValueOnce(reservation({ replayed: true, status: "succeeded", output_asset_id: ASSET }));
    maybeSingle.mockResolvedValue({ data: { id: ASSET, content: { a: 1 }, campaign_id: null }, error: null });

    const outcome = await runGeneration(options);
    expect(outcome).toMatchObject({ kind: "replayed", assetId: ASSET });
    expect(generateStructured).not.toHaveBeenCalled();
  });

  it("reports a duplicate in-flight request", async () => {
    rpc.mockResolvedValueOnce(reservation({ replayed: true, status: "running" }));
    await expect(runGeneration(options)).rejects.toMatchObject({ code: "already_in_progress", status: 409 });
  });
});
