/**
 * Only allow same-origin, path-only redirect targets. Prevents open redirects via
 * `?next=https://evil.example` or protocol-relative `//evil.example`.
 */
export function safeRedirectPath(value: unknown, fallback = "/dashboard"): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 512) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  // Reject control characters and backslashes that some browsers normalise into "//".
  if (/[\u0000-\u001f\\]/.test(value)) return fallback;
  try {
    const url = new URL(value, "http://vyra.local");
    if (url.origin !== "http://vyra.local") return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

export const PROTECTED_PREFIXES = ["/dashboard", "/admin", "/mfa"] as const;
export const AUTH_PAGES = ["/login", "/register"] as const;

export function isProtectedPath(pathname: string) {
  return PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
