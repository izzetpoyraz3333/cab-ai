import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

/*
 * Model fallback chain with a fake Gemini SDK: which failures move on to the next model,
 * which stop immediately, and that the deadline and caller aborts are respected.
 */

const mocks = vi.hoisted(() => ({ generateContent: vi.fn() }));

vi.mock("@google/genai", () => {
  class ApiError extends Error {
    status: number;
    constructor({ message, status }: { message: string; status: number }) {
      super(message);
      this.status = status;
    }
  }
  class GoogleGenAI {
    models = { generateContent: mocks.generateContent };
  }
  return { ApiError, GoogleGenAI };
});

const { ApiError } = await import("@google/genai");
const { GeminiProvider } = await import("@/lib/ai/providers/gemini");

const schema = z.object({ greeting: z.string() });
const ok = (text = '{"greeting":"Merhaba"}') => ({ text, candidates: [{ finishReason: "STOP" }], modelVersion: undefined, usageMetadata: {} });
const apiError = (status: number, message = "error") => new ApiError({ message, status } as never);
/** Queue one outcome per call (persistent mock implementations misbehave across tests here). */
const queue = (...outcomes: Array<() => unknown>) => {
  for (const o of outcomes) mocks.generateContent.mockImplementationOnce(o as never);
};
const reject = (error: unknown) => () => Promise.reject(error);
type Req = { config: { abortSignal: AbortSignal } };
const hang = (req: Req) =>
  new Promise((_, rej) => req.config.abortSignal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))));
const calledModels = () => mocks.generateContent.mock.calls.map(([req]) => (req as { model: string }).model);

function provider(timeoutMs = 60_000, perModelTimeoutMs = 30_000) {
  return new GeminiProvider({ apiKey: "test-key-123", models: ["primary", "backup-1", "backup-2"], timeoutMs, perModelTimeoutMs, roundBackoffMs: 5 });
}

beforeEach(() => mocks.generateContent.mockReset());

describe("Gemini model fallback", () => {
  it("uses the primary model when it answers", async () => {
    mocks.generateContent.mockResolvedValue(ok());
    const r = await provider().generateStructured({ system: "s", prompt: "p", schema });
    expect(r.data).toEqual({ greeting: "Merhaba" });
    expect(r.model).toBe("primary");
    expect(calledModels()).toEqual(["primary"]);
  });

  it.each([
    ["overloaded (503)", apiError(503)],
    ["retired (404)", apiError(404)],
    ["rate limited (429)", apiError(429)],
    ["network failure", new TypeError("fetch failed")],
  ])("moves to the next model when the primary is %s", async (_label, error) => {
    mocks.generateContent.mockRejectedValueOnce(error).mockResolvedValue(ok());
    const r = await provider().generateStructured({ system: "s", prompt: "p", schema });
    expect(r.model).toBe("backup-1");
    expect(calledModels()).toEqual(["primary", "backup-1"]);
  });

  it("moves on after a model returns invalid JSON twice", async () => {
    mocks.generateContent.mockResolvedValueOnce(ok("{}")).mockResolvedValueOnce(ok("not json")).mockResolvedValue(ok());
    const r = await provider().generateStructured({ system: "s", prompt: "p", schema });
    expect(calledModels()).toEqual(["primary", "primary", "backup-1"]);
    expect(r.model).toBe("backup-1");
  });

  it("moves on when a model is too slow", async () => {
    mocks.generateContent.mockImplementationOnce(
      ({ config }: { config: { abortSignal: AbortSignal } }) =>
        new Promise((_, reject) => config.abortSignal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })))),
    );
    mocks.generateContent.mockResolvedValue(ok());
    const r = await provider(60_000, 50).generateStructured({ system: "s", prompt: "p", schema });
    expect(r.model).toBe("backup-1");
  });

  it("walks the chain up to three times while every failure is transient, then reports it", async () => {
    queue(...Array.from({ length: 9 }, () => reject(apiError(503))));
    await expect(provider().generateStructured({ system: "s", prompt: "p", schema })).rejects.toMatchObject({ code: "ai_model_unavailable" });
    expect(calledModels()).toHaveLength(9);
  });

  it("recovers on a later pass when an overload clears", async () => {
    queue(reject(apiError(503)), reject(apiError(503)), reject(apiError(429)), () => Promise.resolve(ok()));
    const r = await provider().generateStructured({ system: "s", prompt: "p", schema });
    expect(r.data).toEqual({ greeting: "Merhaba" });
    expect(calledModels()).toHaveLength(4);
  });

  it("does not start another pass after slow or broken answers", async () => {
    queue(reject(apiError(503)), () => Promise.resolve(ok("{}")), () => Promise.resolve(ok("{}")), reject(apiError(503)));
    await expect(provider().generateStructured({ system: "s", prompt: "p", schema })).rejects.toMatchObject({ code: "ai_model_unavailable" });
    expect(calledModels()).toEqual(["primary", "backup-1", "backup-1", "backup-2"]);
  });

  it.each([
    ["bad credentials", apiError(401), "ai_invalid_credentials"],
    ["a safety block", null, "ai_content_blocked"],
  ])("stops immediately on %s (another model wouldn't help)", async (_label, error, code) => {
    if (error) queue(reject(error));
    else queue(() => Promise.resolve({ text: "", promptFeedback: { blockReason: "SAFETY" }, candidates: [] }));
    await expect(provider().generateStructured({ system: "s", prompt: "p", schema })).rejects.toMatchObject({ code });
    expect(calledModels()).toEqual(["primary"]);
  });

  it("does not start another model once the total budget is spent", async () => {
    queue(hang as never);
    // 5.2 s total, 5.1 s per model: after the first timeout less than the 5 s minimum is left.
    await expect(provider(5_200, 5_100).generateStructured({ system: "s", prompt: "p", schema })).rejects.toMatchObject({ code: "ai_timeout" });
    expect(calledModels()).toEqual(["primary"]);
  }, 15_000);

  it("stops at once when the caller cancels", async () => {
    const controller = new AbortController();
    queue(() => {
      controller.abort();
      return Promise.reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
    });
    await expect(provider().generateStructured({ system: "s", prompt: "p", schema, signal: controller.signal })).rejects.toThrow();
    expect(calledModels()).toEqual(["primary"]);
  });

  it("deduplicates the model list", () => {
    const p = new GeminiProvider({ apiKey: "k-123456789", models: ["a", "a", "b"], timeoutMs: 10_000 });
    expect(p.model).toBe("a");
  });
});

describe("cooldown after failures", () => {
  it("skips a model whose daily quota is exhausted on the next request", async () => {
    const p = provider();
    queue(reject(apiError(429, '{"error":{"details":[{"retryDelay":"44967s"}]}}')), () => Promise.resolve(ok()));
    await p.generateStructured({ system: "s", prompt: "p", schema });
    mocks.generateContent.mockReset();
    queue(() => Promise.resolve(ok()));
    const r = await p.generateStructured({ system: "s", prompt: "p", schema });
    expect(r.model).toBe("backup-1");
    expect(calledModels()).toEqual(["backup-1"]);
  });

  it("still tries cooling models (last) when every healthy one fails", async () => {
    const p = provider();
    queue(reject(apiError(503)), () => Promise.resolve(ok()));
    await p.generateStructured({ system: "s", prompt: "p", schema });
    mocks.generateContent.mockReset();
    queue(reject(apiError(503)), reject(apiError(503)), () => Promise.resolve(ok()));
    const r = await p.generateStructured({ system: "s", prompt: "p", schema });
    expect(calledModels()).toEqual(["backup-1", "backup-2", "primary"]);
    expect(r.model).toBe("primary");
  });

  it("reads Google's retry hint", async () => {
    const { retryDelayMs } = await import("@/lib/ai/providers/gemini");
    expect(retryDelayMs(new Error('... "retryDelay": "44967s" ...'))).toBe(44_967_000);
    expect(retryDelayMs(new Error("no hint"))).toBeNull();
  });
});

describe("request shaping", () => {
  it("sends a thinking level only to models configured for it", async () => {
    const p = new GeminiProvider({ apiKey: "k-123456789", models: ["fast", "lite"], timeoutMs: 60_000, thinkingLevel: { lite: "MINIMAL" } });
    queue(reject(apiError(503)), () => Promise.resolve(ok()));
    await p.generateStructured({ system: "s", prompt: "p", schema });
    const configs = mocks.generateContent.mock.calls.map(([req]) => (req as { config: { thinkingConfig?: unknown } }).config.thinkingConfig);
    expect(configs).toEqual([undefined, { thinkingLevel: "MINIMAL" }]);
  });

  it("repairs overflow and applies the request's normaliser before validating", async () => {
    const strict = z.object({ tags: z.array(z.string().min(1).max(10)).max(2), title: z.string().max(12) });
    queue(() => Promise.resolve(ok(JSON.stringify({ tags: "#one #two #three", title: "A very long title indeed" }))));
    const r = await provider().generateStructured({
      system: "s",
      prompt: "p",
      schema: strict,
      normalize: (raw) => ({ ...(raw as object), tags: String((raw as { tags: string }).tags).split(" ") }),
    });
    expect(r.data).toEqual({ tags: ["#one", "#two"], title: "A very long" });
    expect(calledModels()).toEqual(["primary"]);
  });
});
