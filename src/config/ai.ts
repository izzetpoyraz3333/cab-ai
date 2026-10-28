/**
 * Central AI configuration. Feature code never names a model directly.
 * `gemini-flash-latest` is Google's rolling alias for the current Flash model;
 * pin a specific version with GEMINI_MODEL for reproducible output.
 */
export const aiConfig = {
  defaultProvider: "gemini",
  gemini: {
    defaultModel: "gemini-flash-latest",
  },
  /** Hard ceiling for a single provider request (overridable with AI_TIMEOUT_MS). */
  defaultTimeoutMs: 45_000,
  /** Re-ask once when the model returns JSON that fails schema validation. */
  maxStructuredAttempts: 2,
} as const;

/** Feature ids must match rows in the `ai_features` table. */
export type AIFeature = "campaign" | "visual_prompt" | "assistant";
