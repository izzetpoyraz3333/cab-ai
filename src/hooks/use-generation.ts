"use client";

import { useCallback, useRef, useState } from "react";

export type GenerationErrorState = {
  code: string;
  message: string;
  fieldErrors?: Record<string, string>;
};

type Success<T> = { assetId: string; campaignId?: string | null; content: T; units: number; replayed: boolean };

export type GenerationState<T> =
  | { status: "idle" }
  | { status: "pending"; startedAt: number }
  | { status: "success"; result: Success<T> }
  | { status: "error"; error: GenerationErrorState }
  | { status: "cancelled" };

/**
 * Calls a generation endpoint with an idempotency key. A retry of the *same* attempt
 * (network hiccup) reuses the key so the server never charges twice; a new "Generate"
 * click gets a fresh key.
 */
export function useGeneration<TBody, TContent>(endpoint: string, parse: (content: unknown) => TContent | null) {
  const [state, setState] = useState<GenerationState<TContent>>({ status: "idle" });
  const controller = useRef<AbortController | null>(null);
  const lastAttempt = useRef<{ key: string; body: TBody } | null>(null);

  const send = useCallback(
    async (body: TBody, key: string): Promise<GenerationState<TContent>> => {
      controller.current?.abort();
      const ctrl = new AbortController();
      controller.current = ctrl;
      lastAttempt.current = { key, body };
      setState({ status: "pending", startedAt: Date.now() });
      // Every exit path sets and returns the final state so callers can react in their event handler.
      // A request superseded by a newer one must not overwrite the newer request's state.
      const finish = (next: GenerationState<TContent>) => {
        if (controller.current === ctrl) setState(next);
        return next;
      };

      let response: Response;
      try {
        response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": key },
          body: JSON.stringify(body),
          signal: ctrl.signal,
        });
      } catch (error) {
        if (ctrl.signal.aborted) return finish({ status: "cancelled" });
        console.warn("generation request failed", error);
        return finish({
          status: "error",
          error: { code: "network", message: "We couldn't reach the server. Check your connection and retry." },
        });
      }

      const json: unknown = await response.json().catch(() => null);
      if (ctrl.signal.aborted) return finish({ status: "cancelled" });
      if (!response.ok || !isOk(json)) {
        const err = isErrorBody(json)
          ? json.error
          : { code: "internal", message: "Something went wrong on our side. Please try again." };
        return finish({ status: "error", error: err });
      }
      const content = parse(json.content);
      if (!content) {
        return finish({
          status: "error",
          error: { code: "invalid", message: "The result couldn't be displayed. It's saved in your library." },
        });
      }
      return finish({
        status: "success",
        result: {
          assetId: json.assetId,
          campaignId: json.campaignId ?? null,
          content,
          units: json.units,
          replayed: json.replayed,
        },
      });
    },
    [endpoint, parse],
  );

  const generate = useCallback((body: TBody) => send(body, crypto.randomUUID()), [send]);

  /** Retry the last attempt with the same key (safe: never double-charges). */
  const retry = useCallback(() => {
    if (lastAttempt.current) return send(lastAttempt.current.body, lastAttempt.current.key);
  }, [send]);

  const cancel = useCallback(() => controller.current?.abort(), []);
  const reset = useCallback(() => setState({ status: "idle" }), []);

  return { state, generate, retry, cancel, reset };
}

type OkBody = { ok: true; assetId: string; campaignId?: string | null; content: unknown; units: number; replayed: boolean };

function isOk(json: unknown): json is OkBody {
  return typeof json === "object" && json !== null && (json as { ok?: unknown }).ok === true && typeof (json as OkBody).assetId === "string";
}

function isErrorBody(json: unknown): json is { ok: false; error: GenerationErrorState } {
  if (typeof json !== "object" || json === null) return false;
  const error = (json as { error?: unknown }).error;
  return typeof error === "object" && error !== null && typeof (error as GenerationErrorState).message === "string";
}
