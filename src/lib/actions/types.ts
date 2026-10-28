import type { z } from "zod";

/** Shape returned by every Server Action used with useActionState. */
export type ActionState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Echo of non-sensitive submitted values so inputs survive React's post-action form reset. */
  values?: Record<string, string>;
};

export const idleState: ActionState = { status: "idle" };

export function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (key && !out[key]) out[key] = issue.message;
  }
  return out;
}

export function invalid(
  error: z.ZodError,
  values?: Record<string, string>,
  message = "Please fix the highlighted fields.",
): ActionState {
  return { status: "error", message, fieldErrors: fieldErrorsFrom(error), values };
}

export function failure(message: string, values?: Record<string, string>): ActionState {
  return { status: "error", message, values };
}

/** Read named text fields from FormData (files and missing fields become ""). */
export function textFields<K extends string>(formData: FormData, names: readonly K[]): Record<K, string> {
  const out = {} as Record<K, string>;
  for (const name of names) {
    const value = formData.get(name);
    out[name] = typeof value === "string" ? value : "";
  }
  return out;
}

/** Mutations that return data to the client (not form-driven). */
export type MutationResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
