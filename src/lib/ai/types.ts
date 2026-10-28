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
