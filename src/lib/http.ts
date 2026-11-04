import "server-only";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { fieldErrorsFrom } from "@/lib/actions/types";
import { GenerationError, toErrorBody } from "@/lib/ai/errors";
import { isSameOrigin } from "@/lib/security/request";

const NO_STORE = { "Cache-Control": "private, no-store" };

export function jsonOk<T extends object>(body: T, status = 200) {
  return NextResponse.json({ ok: true, ...body }, { status, headers: NO_STORE });
}

export function jsonError(error: GenerationError) {
  return NextResponse.json(toErrorBody(error), { status: error.status, headers: NO_STORE });
}

/** Read a JSON body with a hard size cap; malformed or oversized bodies become `invalid_input`. */
export async function readJson(request: Request, maxBytes = 32_000): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > maxBytes) throw new GenerationError("invalid_input");
  const text = await request.text();
  if (text.length > maxBytes) throw new GenerationError("invalid_input");
  try {
    return JSON.parse(text);
  } catch {
    throw new GenerationError("invalid_input");
  }
}

export function validationError(error: z.ZodError) {
  return new GenerationError("invalid_input", { fieldErrors: fieldErrorsFrom(error) });
}

/**
 * Wrap a route handler so every thrown error becomes a safe JSON response. State-changing
 * requests from another origin are rejected before the handler runs (CSRF defence in depth
 * on top of the SameSite session cookie).
 */
export function handleRoute(handler: (request: Request) => Promise<Response>) {
  return async (request: Request) => {
    if (request.method !== "GET" && request.method !== "HEAD" && !isSameOrigin(request)) {
      return jsonError(new GenerationError("unauthorized"));
    }
    try {
      return await handler(request);
    } catch (error) {
      // Next.js control flow (prerender bail-out, redirect, notFound) must propagate.
      unstable_rethrow(error);
      if (error instanceof GenerationError) return jsonError(error);
      console.error("[api] unhandled error", error);
      return jsonError(new GenerationError("internal"));
    }
  };
}
