import "server-only";
import { ApiError, GoogleGenAI } from "@google/genai";
import { aiConfig } from "@/config/ai";
import { GenerationError, type GenerationErrorCode } from "../errors";
import { parseModelJson, toProviderJsonSchema } from "../json-schema";
import type { StructuredRequest, StructuredResult, TextProvider } from "../types";

type GeminiOptions = { apiKey: string; model: string; timeoutMs: number };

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

export class GeminiProvider implements TextProvider {
  readonly id = "gemini";
  readonly model: string;
  private readonly client: GoogleGenAI;
  private readonly timeoutMs: number;

  constructor({ apiKey, model, timeoutMs }: GeminiOptions) {
    this.client = new GoogleGenAI({ apiKey });
    this.model = model;
    this.timeoutMs = timeoutMs;
  }

  async generateStructured<T>(request: StructuredRequest<T>): Promise<StructuredResult<T>> {
    const responseJsonSchema = toProviderJsonSchema(request.schema);
    let lastCode: GenerationErrorCode = "ai_unknown";

    for (let attempt = 1; attempt <= aiConfig.maxStructuredAttempts; attempt++) {
      const timeout = AbortSignal.timeout(this.timeoutMs);
      const signal = request.signal ? AbortSignal.any([request.signal, timeout]) : timeout;
      const started = Date.now();
      try {
        const response = await this.client.models.generateContent({
          model: this.model,
          contents: [{ role: "user", parts: [{ text: request.prompt }] }],
          config: {
            systemInstruction: request.system,
            temperature: request.temperature ?? 0.8,
            maxOutputTokens: request.maxOutputTokens ?? 4096,
            responseMimeType: "application/json",
            responseJsonSchema,
            abortSignal: signal,
          },
        });

        if (response.promptFeedback?.blockReason) throw new GenerationError("ai_content_blocked");
        const candidate = response.candidates?.[0];
        if (candidate?.finishReason === "SAFETY" || candidate?.finishReason === "PROHIBITED_CONTENT") {
          throw new GenerationError("ai_content_blocked");
        }
        const text = response.text;
        if (!text?.trim()) throw new GenerationError("ai_empty_response");

        const parsed = request.schema.safeParse(parseModelJson(text));
        if (!parsed.success) {
          lastCode = "ai_invalid_output";
          // Log the shape problem, not the content.
          console.warn("[ai:gemini] schema validation failed", {
            attempt,
            issues: parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.code}`),
          });
          continue;
        }

        console.info("[ai:gemini] ok", { model: this.model, attempt, ms: Date.now() - started });
        return {
          data: parsed.data,
          provider: this.id,
          model: response.modelVersion ?? this.model,
          usage: {
            inputTokens: response.usageMetadata?.promptTokenCount,
            outputTokens: response.usageMetadata?.candidatesTokenCount,
          },
          attempts: attempt,
        };
      } catch (error) {
        if (error instanceof GenerationError) throw error;
        // A caller-initiated abort is not a timeout; surface it as-is.
        if (request.signal?.aborted) throw error;
        const code = normalizeGeminiError(error, timeout.aborted);
        console.error("[ai:gemini] request failed", {
          code,
          status: error instanceof ApiError ? error.status : undefined,
          ms: Date.now() - started,
        });
        throw new GenerationError(code, { cause: error });
      }
    }
    throw new GenerationError(lastCode);
  }
}
