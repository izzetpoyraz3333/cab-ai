import "server-only";
import { getServerEnv } from "@/lib/env/server";
import { GenerationError } from "./errors";
import { GeminiProvider } from "./providers/gemini";
import type { TextProvider } from "./types";

export function isTextAIConfigured() {
  return Boolean(getServerEnv().GEMINI_API_KEY);
}

/** Non-secret description of the active provider, safe to show to admins. */
export function describeTextProvider() {
  const env = getServerEnv();
  return {
    provider: "gemini",
    model: env.GEMINI_MODEL,
    fallbackModels: env.GEMINI_FALLBACK_MODELS,
    configured: Boolean(env.GEMINI_API_KEY),
    timeoutMs: env.AI_TIMEOUT_MS,
  };
}

let instance: TextProvider | undefined;

/** Returns the configured text provider or throws `ai_not_configured`. */
export function getTextProvider(): TextProvider {
  const env = getServerEnv();
  if (!env.GEMINI_API_KEY) throw new GenerationError("ai_not_configured");
  instance ??= new GeminiProvider({
    apiKey: env.GEMINI_API_KEY,
    models: [env.GEMINI_MODEL, ...env.GEMINI_FALLBACK_MODELS],
    timeoutMs: env.AI_TIMEOUT_MS,
  });
  return instance;
}

/** Image generation is intentionally not wired up: no provider has been chosen yet. */
export function isImageAIConfigured() {
  return false;
}
