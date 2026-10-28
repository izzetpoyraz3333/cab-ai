import "server-only";
import { z } from "zod";

export const PAGE_SIZE = 20;

export const uuidSchema = z.uuid();

export function isUuid(value: unknown): value is string {
  return uuidSchema.safeParse(value).success;
}

/**
 * Normalise user search input for PostgREST `ilike` filters. Characters that have
 * meaning in PostgREST filter syntax (`,` `(` `)` `"`) or in LIKE patterns are removed,
 * so input can't break out of the filter expression.
 */
export function sanitizeSearch(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const cleaned = value
    .replace(/[,()"'\\%*_:]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
  return cleaned.length > 0 ? cleaned : undefined;
}

export function parsePage(value: unknown): number {
  const n = typeof value === "string" ? Number.parseInt(value, 10) : NaN;
  return Number.isFinite(n) && n > 0 && n < 10_000 ? n : 1;
}

export function rangeFor(page: number, size = PAGE_SIZE): [number, number] {
  const from = (page - 1) * size;
  return [from, from + size - 1];
}

export type Paginated<T> = { items: T[]; page: number; pageCount: number; total: number };

export function paginated<T>(items: T[] | null, count: number | null, page: number, size = PAGE_SIZE): Paginated<T> {
  const total = count ?? 0;
  return { items: items ?? [], page, total, pageCount: Math.max(1, Math.ceil(total / size)) };
}

/** Thrown when a query fails for reasons other than "not found"; rendered by error.tsx. */
export class DataError extends Error {
  constructor(context: string, cause?: { message?: string; code?: string }) {
    super(`${context} failed`);
    this.name = "DataError";
    // Log server-side with the code only; never forward DB messages to the client.
    console.error(`[data] ${context} failed`, cause?.code ?? "", cause?.message ?? "");
  }
}
