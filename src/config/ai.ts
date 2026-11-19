/**
 * Central AI configuration. Feature code never names a model directly.
 *
 * Gemini models are tried in order: the primary (GEMINI_MODEL or `defaultModel`), then each
 * fallback (GEMINI_FALLBACK_MODELS or `fallbackModels`) when the previous one is overloaded,
 * out of quota, retired or too slow. Free-tier quotas are counted per model, so the chain
 * also adds their daily allowances together. The fallbacks are Google's rolling `-latest`
 * aliases, which keep resolving to a current model when pinned versions are retired.
 */
export const aiConfig = {
  defaultProvider: "gemini",
  gemini: {
    // Cheapest current model first; the stronger Flash model only steps in when the lite
    // models are busy or out of quota. (Gemini 2.5 models return 404 for new accounts.)
    defaultModel: "gemini-3.5-flash-lite",
    fallbackModels: ["gemini-3.1-flash-lite", "gemini-3.5-flash", "gemini-flash-latest"],
    /**
     * Per-model thinking level, only where verified: MINIMAL makes the lite models faster and
     * cheaper on structured copy (thinking tokens are billed); other models keep their default
     * (some reject MINIMAL).
     */
    thinkingLevel: { "gemini-3.5-flash-lite": "MINIMAL", "gemini-flash-lite-latest": "MINIMAL" } as Record<string, "MINIMAL" | "LOW" | "MEDIUM" | "HIGH">,
  },
  /** Total budget for one generation across every model tried (overridable with AI_TIMEOUT_MS). */
  defaultTimeoutMs: 120_000,
  /** Longest a single model may take before we move on to the next one. */
  perModelTimeoutMs: 50_000,
  /** How long a model is skipped after it fails (it's retried first if every model is cooling down). */
  cooldownMs: {
    overloaded: 30_000, // 503
    timeout: 120_000,
    rateLimited: 60_000, // 429 without a retry hint
    retired: 3_600_000, // 404
  },
  /** Re-ask once when the model returns JSON that fails schema validation. */
  maxStructuredAttempts: 2,
} as const;

/** Feature ids must match rows in the `ai_features` table. */
export type AIFeature = "campaign" | "visual_prompt" | "assistant" | "scene_3d" | "brand_check" | "campaign_translate";
