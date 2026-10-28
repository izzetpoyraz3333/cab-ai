import "server-only";
import { createHash, createHmac } from "node:crypto";
import { getAppSecret, getServerEnv } from "@/lib/env/server";
import { publicEnv } from "@/lib/env/public";
import { randomToken, safeEqual } from "@/lib/security/crypto";
import type { GoogleProfile } from "./accounts";

/*
 * Google sign-in: OAuth 2.0 authorization-code flow with PKCE (S256), a random `state`
 * (CSRF) and `nonce` (ID-token replay), held in a short-lived, HMAC-signed, httpOnly cookie.
 * The ID token is received directly from Google's token endpoint over TLS, which OIDC
 * permits in place of signature verification; we still validate iss, aud, exp and nonce.
 */

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
export const OAUTH_COOKIE = "vyra_oauth";
const OAUTH_TTL_SECONDS = 600;

export const googleRedirectUri = () => new URL("/api/auth/google/callback", publicEnv.siteUrl).toString();

type OAuthState = { state: string; verifier: string; nonce: string; next: string; exp: number };

function sign(payload: string) {
  return createHmac("sha256", getAppSecret()).update(`oauth:${payload}`).digest("base64url");
}

export function packState(s: OAuthState) {
  const payload = Buffer.from(JSON.stringify(s)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function unpackState(cookie: string | undefined): OAuthState | null {
  if (!cookie) return null;
  const [payload, mac] = cookie.split(".");
  if (!payload || !mac || !safeEqual(mac, sign(payload))) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as OAuthState;
    return s.exp > Date.now() ? s : null;
  } catch {
    return null;
  }
}

export function startGoogleFlow(next: string, locale: string) {
  const env = getServerEnv();
  const state: OAuthState = { state: randomToken(24), verifier: randomToken(48), nonce: randomToken(24), next, exp: Date.now() + OAUTH_TTL_SECONDS * 1000 };
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: googleRedirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state: state.state,
    nonce: state.nonce,
    code_challenge: createHash("sha256").update(state.verifier).digest("base64url"),
    code_challenge_method: "S256",
    // Always show the account chooser so shared computers don't silently reuse an account.
    prompt: "select_account",
    hl: locale,
  }).toString();
  return { url: url.toString(), cookie: packState(state), maxAge: OAUTH_TTL_SECONDS };
}

type IdTokenClaims = { iss?: string; aud?: string; exp?: number; nonce?: string; sub?: string; email?: string; email_verified?: boolean; name?: string; picture?: string; locale?: string };

export function decodeIdToken(idToken: string): IdTokenClaims | null {
  const part = idToken.split(".")[1];
  if (!part) return null;
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as IdTokenClaims;
  } catch {
    return null;
  }
}

export function validateClaims(claims: IdTokenClaims | null, expected: { clientId: string; nonce: string }, nowMs = Date.now()): GoogleProfile | null {
  if (!claims) return null;
  if (claims.iss !== "https://accounts.google.com" && claims.iss !== "accounts.google.com") return null;
  if (claims.aud !== expected.clientId) return null;
  if (!claims.exp || claims.exp * 1000 < nowMs) return null;
  if (!claims.nonce || !safeEqual(claims.nonce, expected.nonce)) return null;
  if (!claims.sub || !claims.email) return null;
  return {
    sub: claims.sub,
    email: claims.email.toLowerCase(),
    emailVerified: claims.email_verified === true,
    name: claims.name?.slice(0, 80),
    picture: claims.picture?.startsWith("https://") ? claims.picture.slice(0, 500) : undefined,
    locale: claims.locale?.startsWith("tr") ? "tr" : "en",
  };
}

export async function exchangeCode(code: string, verifier: string): Promise<IdTokenClaims | null> {
  const env = getServerEnv();
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID!,
      client_secret: env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: googleRedirectUri(),
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { id_token?: string };
  return data.id_token ? decodeIdToken(data.id_token) : null;
}
