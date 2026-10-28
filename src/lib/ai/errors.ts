/**
 * Normalised errors for the AI and generation pipeline. Every failure the user can see
 * maps to one of these codes, an HTTP status, a safe message, and whether the reserved
 * credits are refunded.
 */
export type GenerationErrorCode =
  // provider
  | "ai_not_configured"
  | "ai_invalid_credentials"
  | "ai_timeout"
  | "ai_rate_limited"
  | "ai_model_unavailable"
  | "ai_invalid_output"
  | "ai_empty_response"
  | "ai_content_blocked"
  | "ai_network"
  | "ai_unknown"
  // accounting / platform
  | "quota_exceeded"
  | "rate_limited"
  | "too_many_concurrent"
  | "account_suspended"
  | "feature_unavailable"
  | "accounting_unavailable"
  | "already_in_progress"
  | "invalid_input"
  | "not_found"
  | "unauthorized"
  | "mfa_required"
  | "internal";

type ErrorSpec = { status: number; message: string };

export const ERROR_SPECS: Record<GenerationErrorCode, ErrorSpec> = {
  ai_not_configured: {
    status: 503,
    message: "AI generation isn't configured on this server yet. An administrator needs to add a Gemini API key.",
  },
  ai_invalid_credentials: {
    status: 503,
    message: "The AI provider rejected the server's credentials. An administrator has been notified in the logs.",
  },
  ai_timeout: { status: 504, message: "The AI took too long to respond. Your credits were refunded — please try again." },
  ai_rate_limited: {
    status: 503,
    message: "The AI provider is busy right now. Your credits were refunded — try again in a minute.",
  },
  ai_model_unavailable: {
    status: 503,
    message: "The AI model is temporarily unavailable. Your credits were refunded — please try again shortly.",
  },
  ai_invalid_output: {
    status: 502,
    message: "The AI returned an incomplete result. Your credits were refunded — regenerating usually fixes this.",
  },
  ai_empty_response: { status: 502, message: "The AI returned an empty result. Your credits were refunded — please try again." },
  ai_content_blocked: {
    status: 422,
    message: "The AI provider declined this request under its safety policy. Try rephrasing your brief.",
  },
  ai_network: { status: 503, message: "We couldn't reach the AI provider. Your credits were refunded — please try again." },
  ai_unknown: { status: 502, message: "Something went wrong while generating. Your credits were refunded." },
  quota_exceeded: {
    status: 402,
    message: "You've used all of this month's credits. They reset at the start of next month.",
  },
  rate_limited: { status: 429, message: "You're generating very quickly. Please wait a minute before trying again." },
  too_many_concurrent: { status: 429, message: "You already have several generations running. Wait for one to finish." },
  account_suspended: { status: 403, message: "Your account is suspended, so AI generation is disabled." },
  feature_unavailable: { status: 503, message: "This tool is temporarily disabled by an administrator." },
  accounting_unavailable: {
    status: 503,
    message: "Usage tracking isn't configured on this server, so generation is disabled to protect your credits.",
  },
  already_in_progress: { status: 409, message: "This request is already being processed." },
  invalid_input: { status: 400, message: "Some fields are invalid. Check the form and try again." },
  not_found: { status: 404, message: "That item doesn't exist or isn't yours." },
  unauthorized: { status: 401, message: "Your session has expired. Please sign in again." },
  mfa_required: { status: 403, message: "Confirm your sign-in with your authenticator app to continue." },
  internal: { status: 500, message: "Something went wrong on our side. Please try again." },
};

/** Codes that are the provider's fault (or ours), so the user should not pay. */
const REFUNDABLE = new Set<GenerationErrorCode>([
  "ai_not_configured",
  "ai_invalid_credentials",
  "ai_timeout",
  "ai_rate_limited",
  "ai_model_unavailable",
  "ai_invalid_output",
  "ai_empty_response",
  "ai_network",
  "ai_unknown",
  "internal",
  // Safety refusals are refunded too: the user received nothing usable.
  "ai_content_blocked",
]);

export class GenerationError extends Error {
  readonly code: GenerationErrorCode;
  readonly status: number;
  readonly refundable: boolean;
  readonly fieldErrors?: Record<string, string>;

  constructor(code: GenerationErrorCode, options: { cause?: unknown; fieldErrors?: Record<string, string> } = {}) {
    super(code, { cause: options.cause });
    this.name = "GenerationError";
    this.code = code;
    this.status = ERROR_SPECS[code].status;
    this.refundable = REFUNDABLE.has(code);
    this.fieldErrors = options.fieldErrors;
  }

  get userMessage() {
    return ERROR_SPECS[this.code].message;
  }
}

/** Map the exception names raised by the accounting RPCs to error codes. */
export function fromDatabaseError(message: string | undefined): GenerationErrorCode {
  const known: GenerationErrorCode[] = [
    "quota_exceeded",
    "rate_limited",
    "too_many_concurrent",
    "account_suspended",
    "feature_unavailable",
  ];
  return known.find((code) => message?.includes(code)) ?? "internal";
}

export type ApiErrorBody = { ok: false; error: { code: GenerationErrorCode; message: string; fieldErrors?: Record<string, string> } };

export function toErrorBody(error: GenerationError): ApiErrorBody {
  return { ok: false, error: { code: error.code, message: error.userMessage, fieldErrors: error.fieldErrors } };
}
