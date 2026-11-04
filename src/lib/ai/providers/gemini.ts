import "server-only";
import { ApiError, GoogleGenAI } from "@google/genai";
import { aiConfig } from "@/config/ai";
import { GenerationError, type GenerationErrorCode } from "../errors";
import { fitToSchema, parseModelJson, toProviderJsonSchema } from "../json-schema";
import type { StructuredRequest, StructuredResult, TextProvider } from "../types";

type GeminiOptions = {
  apiKey: string;
  /** Primary model first, then fallbacks in order. */
  models: string[];
  /** Total budget across every model. */
  timeoutMs: number;
  perModelTimeoutMs?: number;
  thinkingLevel?: Record<string, string>;
  /** Wait before the 2nd/3rd pass over the chain (× pass number). */
  roundBackoffMs?: number;
};

/** Seconds Google asks us to wait, from a 429 body (`"retryDelay": "44967s"`). */
export function retryDelayMs(error: unknown): number | null {
  const m = error instanceof Error ? /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(error.message) : null;
  return m ? Math.round(Number(m[1]) * 1000) : null;
}

function cooldownFor(code: GenerationErrorCode, error: unknown): number {
  const c = aiConfig.cooldownMs;
  if (code === "ai_rate_limited") return Math.min(retryDelayMs(error) ?? c.rateLimited, 24 * 3_600_000);
  if (code === "ai_timeout") return c.timeout;
  if (code === "ai_model_unavailable") return error instanceof ApiError && error.status === 404 ? c.retired : c.overloaded;
  return 0;
}

/** Map an SDK/network failure to our error vocabulary. Exported for tests. */
export function normalizeGeminiError(error: unknown, timedOut: boolean): GenerationErrorCode {
  if (timedOut) return "ai_timeout";
  if (error instanceof ApiError) {
    if (error.status === 400 && /api key/i.test(error.message)) return "ai_invalid_credentials";
    if (error.status === 401 || error.status === 403) return "ai_invalid_credentials";
    if (error.status === 404) return "ai_model_unavailable";
    if (error.status === 429) return "ai_rate_limited";
    if (error.status === 408 || error.status === 504) return "ai_timeout";
    if (error.status >= 500) return "ai_model_unavailable";
    return "ai_unknown";
  }
  if (error instanceof Error) {
    if (error.name === "AbortError" || error.name === "TimeoutError") return "ai_timeout";
    if (error instanceof TypeError || /fetch failed|ECONNRESET|ENOTFOUND|ETIMEDOUT/i.test(error.message)) {
      return "ai_network";
    }
  }
  return "ai_unknown";
}

/**
 * Failures that are about this model right now (overload, retirement, quota, slowness,
 * bad JSON) — worth trying the next model. Credentials, safety blocks and empty answers
 * would fail the same way everywhere, so they stop the chain.
 */
const TRY_NEXT_MODEL = new Set<GenerationErrorCode>(["ai_model_unavailable", "ai_rate_limited", "ai_timeout", "ai_network", "ai_invalid_output", "ai_unknown"]);
/** Don't start another model with less time than this left. */
const MIN_ATTEMPT_MS = 5_000;
/** Failures that usually clear within seconds (overload, rate spikes, network blips). */
const TRANSIENT = new Set<GenerationErrorCode>(["ai_model_unavailable", "ai_rate_limited", "ai_network"]);
/** Passes over the model chain when every model failed transiently. */
const MAX_ROUNDS = 3;
const ROUND_BACKOFF_MS = 3_000;

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

export class GeminiProvider implements TextProvider {
  readonly id = "gemini";
  readonly model: string;
  private readonly models: string[];
  private readonly client: GoogleGenAI;
  private readonly timeoutMs: number;
  private readonly perModelTimeoutMs: number;
  private readonly thinkingLevel: Record<string, string>;
  private readonly roundBackoffMs: number;
  /** model → time until which it's skipped (in-process; resets on restart). */
  private readonly coolingUntil = new Map<string, number>();

  constructor({ apiKey, models, timeoutMs, perModelTimeoutMs = aiConfig.perModelTimeoutMs, thinkingLevel = aiConfig.gemini.thinkingLevel, roundBackoffMs = ROUND_BACKOFF_MS }: GeminiOptions) {
    if (models.length === 0) throw new Error("GeminiProvider needs at least one model");
    this.client = new GoogleGenAI({ apiKey });
    this.models = [...new Set(models)];
    this.model = this.models[0];
    this.timeoutMs = timeoutMs;
    this.perModelTimeoutMs = perModelTimeoutMs;
    this.thinkingLevel = thinkingLevel;
    this.roundBackoffMs = roundBackoffMs;
  }

  /** Healthy models in configured order, then cooling ones (soonest available first). */
  private order(now = Date.now()) {
    const until = (m: string) => this.coolingUntil.get(m) ?? 0;
    const ready = this.models.filter((m) => until(m) <= now);
    const cooling = this.models.filter((m) => until(m) > now).sort((a, b) => until(a) - until(b));
    return [...ready, ...cooling];
  }

  async generateStructured<T>(request: StructuredRequest<T>): Promise<StructuredResult<T>> {
    const deadline = Date.now() + this.timeoutMs;
    let lastCode: GenerationErrorCode = "ai_unknown";

    for (let round = 0; round < MAX_ROUNDS; round++) {
      if (round > 0) {
        // Overload spikes are usually short: wait a moment, then walk the chain again.
        const wait = this.roundBackoffMs * round;
        if (deadline - Date.now() < wait + MIN_ATTEMPT_MS) break;
        await sleep(wait, request.signal);
      }
      let onlyTransient = true;
      const models = this.order();
      for (const [index, model] of models.entries()) {
        const remaining = deadline - Date.now();
        if ((index > 0 || round > 0) && remaining < MIN_ATTEMPT_MS) break;
        try {
          const result = await this.tryModel(model, request, Math.min(request.perModelTimeoutMs ?? this.perModelTimeoutMs, remaining));
          this.coolingUntil.delete(model);
          if (model !== this.models[0] || round > 0) console.info("[ai:gemini] served by fallback model", { model, round, tried: models.slice(0, index) });
          return result;
        } catch (error) {
          // A caller-initiated abort (user cancelled, client disconnected) ends everything.
          if (request.signal?.aborted) throw error;
          const code = error instanceof GenerationError ? error.code : "ai_unknown";
          lastCode = code;
          const cool = cooldownFor(code, error instanceof GenerationError ? error.cause : error);
          if (cool > 0) this.coolingUntil.set(model, Date.now() + cool);
          if (!TRY_NEXT_MODEL.has(code)) throw error;
          if (!TRANSIENT.has(code)) onlyTransient = false;
        }
      }
      // Bad JSON or slow models won't improve by asking again right away.
      if (!onlyTransient) break;
    }
    throw new GenerationError(lastCode);
  }

  private async tryModel<T>(model: string, request: StructuredRequest<T>, budgetMs: number): Promise<StructuredResult<T>> {
    const responseJsonSchema = toProviderJsonSchema(request.schema, { bounds: request.providerBounds !== false });
    const timeout = AbortSignal.timeout(budgetMs);
    const signal = request.signal ? AbortSignal.any([request.signal, timeout]) : timeout;

    for (let attempt = 1; attempt <= aiConfig.maxStructuredAttempts; attempt++) {
      const started = Date.now();
      try {
        const response = await this.client.models.generateContent({
          model,
          contents: [{ role: "user", parts: [{ text: request.prompt }] }],
          config: {
            systemInstruction: request.system,
            temperature: request.temperature ?? 0.8,
            maxOutputTokens: request.maxOutputTokens ?? 8192,
            responseMimeType: "application/json",
            responseJsonSchema,
            abortSignal: signal,
            ...(this.thinkingLevel[model] ? { thinkingConfig: { thinkingLevel: this.thinkingLevel[model] as never } } : {}),
          },
        });

        if (response.promptFeedback?.blockReason) throw new GenerationError("ai_content_blocked");
        const candidate = response.candidates?.[0];
        if (candidate?.finishReason === "SAFETY" || candidate?.finishReason === "PROHIBITED_CONTENT") {
          throw new GenerationError("ai_content_blocked");
        }
        const text = response.text;
        if (!text?.trim()) throw new GenerationError("ai_empty_response");

        const raw = parseModelJson(text);
        const parsed = request.schema.safeParse(fitToSchema(request.normalize ? request.normalize(raw) : raw, request.schema));
        if (!parsed.success) {
          // Log the shape problem, not the content.
          console.warn("[ai:gemini] schema validation failed", {
            model,
            attempt,
            finishReason: candidate?.finishReason,
            issues: parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.code}`),
          });
          continue;
        }

        console.info("[ai:gemini] ok", { model, attempt, ms: Date.now() - started });
        return {
          data: parsed.data,
          provider: this.id,
          model: response.modelVersion ?? model,
          usage: {
            inputTokens: response.usageMetadata?.promptTokenCount,
            outputTokens: response.usageMetadata?.candidatesTokenCount,
          },
          attempts: attempt,
        };
      } catch (error) {
        if (error instanceof GenerationError) throw error;
        if (request.signal?.aborted) throw error;
        const code = normalizeGeminiError(error, timeout.aborted);
        console.error("[ai:gemini] request failed", {
          model,
          code,
          status: error instanceof ApiError ? error.status : undefined,
          ms: Date.now() - started,
        });
        throw new GenerationError(code, { cause: error });
      }
    }
    throw new GenerationError("ai_invalid_output");
  }
}
