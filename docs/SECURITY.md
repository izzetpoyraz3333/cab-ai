# Security

Everything below runs inside this application and your own PostgreSQL — there is no external
auth or database provider to configure.

## Authentication

| Area | Implementation |
| --- | --- |
| Passwords | scrypt (N=32768, r=8, p=1, 16-byte salt, 64-byte key), constant-time comparison. Unknown emails are checked against a dummy hash so timing doesn't reveal which accounts exist. |
| Sessions | 256-bit random token in an httpOnly, `SameSite=Lax` cookie (`__Host-` prefix + `Secure` on HTTPS). Only its SHA-256 is stored (`auth.sessions`), so a database leak yields no usable sessions. 30-day absolute and 7-day idle expiry; a new token on every sign-in and 2FA step. |
| Email verification | Required before password sign-in. Single-use, hashed tokens (`auth.one_time_tokens`), 24 h for verification, 1 h for reset. |
| Password reset | Identical response whether or not the email exists. A successful reset revokes every session. Changing the password signs out other devices. |
| Google sign-in | OAuth 2.0 code flow with PKCE (S256), `state` and `nonce` in a 10-minute HMAC-signed httpOnly cookie. ID token validated (`iss`, `aud`, `exp`, `nonce`); unverified Google emails are refused; accounts are linked only on a verified email match. |
| Two-factor (TOTP) | RFC 6238, ±1 step drift, replay-protected (`last_used_step`). Secrets AES-256-GCM-encrypted with a key derived (HKDF) from `APP_SECRET`. Ten single-use recovery codes, stored hashed. |
| Database enforcement of 2FA | Restrictive RLS policies (`mfa_satisfied()`): once a user has a verified factor, an aal1 session can't read or write their data even if application code were bypassed. |
| Rate limits | Persistent, in Postgres (`auth.hit_rate_limit`), keyed by SHA-256 of email/IP: login 5/15 min per email and 30/15 min per IP, sign-up 5/h per IP, reset 3/h per email and 10/h per IP, 2FA 6/15 min per user, contact 5/h per IP. |
| CAPTCHA | Cloudflare Turnstile on sign-in, sign-up, reset and contact, verified server-side when both keys are set. |
| CSRF | Server Actions are origin-checked by Next.js; API routes reject cross-origin writes (`isSameOrigin` in `handleRoute`); the session cookie is `SameSite=Lax`. |

## Admin panel

- Role lives in `public.user_roles`, checked server-side on every admin page, data function and action (`requireAdmin`).
- Admins **must** use 2FA (aal2 session). Critical actions (plan changes, suspension, sign-in block,
  session revocation, role changes) also require a second-factor check within the last 15 minutes.
- The last remaining admin can't be removed (database trigger). Admins can't act on themselves for destructive actions.
- `admin_audit_logs` is append-only (trigger blocks update/delete), written in the same transaction as the change.
- The first admin is created only from the server shell: `npm run admin:grant -- email`.
- Admin and auth responses are `Cache-Control: private, no-store`.

## Data and transport

| Threat | Control | Verified by |
| --- | --- | --- |
| Cross-user leakage | Every request runs as the `authenticated` role with the user id in the transaction context; RLS on every table; linked-resource ownership checked in RLS `with check` and in RPCs | `tests/db/rls.test.ts`, `tests/db/usage.test.ts` |
| Auth tables exposure | `auth.*` tables have no grants for request roles; only trusted server code reads them | `tests/db/auth.test.ts` |
| Privilege escalation | Column grants block editing `plan_id`/`is_suspended`; `user_roles` not writable by request roles | `tests/db/rls.test.ts`, `tests/db/security.test.ts` |
| Credit bypass / double charging | Costs from `ai_features`, accounting functions not executable by request roles, row lock, unique idempotency keys | `tests/db/usage.test.ts`, `tests/unit/generation.test.ts` |
| SQL injection | Parameterised queries only; search input escaped for `ilike` | code review, `tests/unit/security.test.ts` |
| Open redirect | `safeRedirectPath` on every `next` parameter, including the OAuth state | `tests/unit/security.test.ts`, E2E |
| Prompt injection | User text delimited and declared as data; tag-closing sequences stripped; assistant tools are read-only and enum-selected | `tests/unit/ai.test.ts` |
| XSS | No `dangerouslySetInnerHTML`; strict CSP (`object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`) | E2E headers test |
| Transport | HSTS (2 years, preload-ready), `upgrade-insecure-requests`, optional HTTP→HTTPS redirect (`FORCE_HTTPS`); database TLS with certificate verification by default; SMTP requires TLS 1.2+ | E2E headers test |
| Secrets exposure | Secrets server-only (`server-only` imports, never `NEXT_PUBLIC_`); env errors name variables, never values; admin UI shows booleans only | code review |
| Account enumeration | Generic login error; identical sign-up and reset responses | E2E |

## Production checklist

- [ ] `APP_SECRET` set (32+ random chars) and backed up — losing it invalidates enrolled authenticators.
- [ ] `NEXT_PUBLIC_SITE_URL` is `https://…`; TLS terminates at your proxy; `FORCE_HTTPS=true` if the proxy forwards plain HTTP.
- [ ] External PostgreSQL with `DATABASE_SSL=require`, a dedicated database and a least-privilege owner role; automated backups.
- [ ] `SMTP_URL` configured (SPF/DKIM on the sending domain).
- [ ] Turnstile keys set before public launch.
- [ ] First admin granted via `npm run admin:grant`, and 2FA set up on first visit to `/admin`.
- [ ] `.env*` and `.data/` never committed or served.
- [ ] Legal pages reviewed.

## Assumptions and limitations

- **Plan-limit triggers** can be exceeded by one under truly concurrent inserts.
- **Request disconnect** aborts the provider call when the runtime propagates `request.signal`; stale jobs are refunded after 10 minutes either way.
- **Embedded database** is for one process. Run scripts only while the app is stopped; use PostgreSQL for multiple instances.
- **Session listing** shows IP and user agent as reported by the proxy (`x-forwarded-for`); configure your proxy to set it.
