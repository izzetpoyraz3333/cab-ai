import type { z } from "zod";

export type TokenUsage = { inputTokens?: number; outputTokens?: number };

export type StructuredRequest<T> = {
  /** Trusted instructions written by us. */
  system: string;
  /** User-derived content. Providers must keep it separate from `system`. */
  prompt: string;
  schema: z.ZodType<T>;
  temperature?: number;
  maxOutputTokens?: number;
  /** Repair known quirks of a raw model answer before validation (e.g. split hashtags). */
  normalize?: (raw: unknown) => unknown;
  /** Send numeric ranges and array lengths to the provider (default true); see toProviderJsonSchema. */
  providerBounds?: boolean;
  /** Per-model time limit for this request; short answers should give up on a stuck model sooner. */
  perModelTimeoutMs?: number;
  signal?: AbortSignal;
};

export type StructuredResult<T> = {
  data: T;
  provider: string;
  model: string;
  usage: TokenUsage;
  attempts: number;
};

/** A text-generation backend. Add a provider by implementing this interface. */
export interface TextProvider {
  readonly id: string;
  readonly model: string;
  generateStructured<T>(request: StructuredRequest<T>): Promise<StructuredResult<T>>;
}
