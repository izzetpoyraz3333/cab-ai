# Security

Everything below runs inside this application and your own PostgreSQL — there is no external
auth or database provider to configure.

## Authentication

| Area | Implementation |
| --- | --- |
| Passwords | scrypt (N=32768, r=8, p=1, 16-byte salt, 64-byte key), constant-time comparison. Unknown emails are checked against a dummy hash so timing doesn't reveal which accounts exist. |
| Sessions | 256-bit random token in an httpOnly, `SameSite=Lax` cookie (`__Host-` prefix + `Secure` on HTTPS). Only its SHA-256 is stored (`auth.sessions`), so a database leak yields no usable sessions. 30-day absolute and 7-day idle expiry; a new token on every sign-in and 2FA step. |
| Email verification | Required before password sign-in. The email carries a link (single-use hashed token, 24 h) **and** a six-digit code (30 min); entering the code confirms the address and signs the new account in. Signing in while unverified sends a fresh code (3/h). |
| Email codes | `auth.email_codes`: HMAC-SHA256 keyed with `APP_SECRET` and bound to user + purpose (a code for one purpose is useless for another), single-use, short expiry, dead after 5 wrong guesses; guesses are also limited per address (10/15 min) and per IP, sends per user (5/15 min). Never stored or logged in clear text. |
| Password reset | Identical response whether or not the email exists (everyone lands on the same code form). Works with the link (1 h) or the six-digit code (15 min). A successful reset revokes every session. Changing the password signs out other devices. |
| Google sign-in | OAuth 2.0 code flow with PKCE (S256), `state` and `nonce` in a 10-minute HMAC-signed httpOnly cookie. ID token validated (`iss`, `aud`, `exp`, `nonce`); unverified Google emails are refused; accounts are linked only on a verified email match. |
| Two-factor (TOTP) | RFC 6238, ±1 step drift, replay-protected (`last_used_step`). Secrets AES-256-GCM-encrypted with a key derived (HKDF) from `APP_SECRET`. Ten single-use recovery codes, stored hashed. |
| Two-factor (email) | Alternative to the app: a six-digit code is emailed at every sign-in (requested by the browser once `/mfa` opens, never on prefetch). Enforced by the same database policies as TOTP; an account that uses the app can never fall back to email codes. Recovery codes work for both. |
| Database enforcement of 2FA | Restrictive RLS policies (`mfa_satisfied()`): once a user has a verified factor, an aal1 session can't read or write their data even if application code were bypassed. |
| Rate limits | Persistent, in Postgres (`auth.hit_rate_limit`), keyed by SHA-256 of email/IP: login 5/15 min per email and 30/15 min per IP, sign-up 5/h per IP, reset 3/h per email and 10/h per IP, 2FA 6/15 min per user, contact 5/h per IP. |
| CAPTCHA | Cloudflare Turnstile on sign-in, sign-up, reset and contact, verified server-side when both keys are set. |
| New-device alerts | First sign-in from a new browser/OS/network (/24 IPv4, /48 IPv6) emails the owner with a link to sign out everywhere; only a SHA-256 fingerprint and a coarse label are stored, never the full IP; sent after the response (`after()`), so sign-in is never delayed | `tests/db/devices.test.ts` |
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
| Community privacy | Public author data only via the `profile_cards` view (no email, plan or suspension); visitors have no access to `profiles`; likes are private, only counts are public; notifications readable by their owner only | `tests/db/community.test.ts` |
| Community abuse | Per-user rate limits (comments 20/10 min, likes 150/10 min, follows 60/10 min, shares 15/h, reports 10/h); one like/report per target; counters and notifications written only by triggers; reports → moderation queue; hidden content and suspended authors vanish from every public query (RLS) | `tests/db/community.test.ts`, E2E `admin.spec.ts` |
| File uploads | Every image decoded and re-encoded with sharp to WebP (EXIF/GPS dropped, orientation applied, resized); only PNG/JPEG/WebP/GIF/AVIF/HEIF accepted — SVG and disguised files rejected; 5 MB and 40 MP limits; random server-generated names (DB check `^[0-9a-f]{32}\.webp$`, request roles can't write the column); stored on disk or, without a persistent disk, in `media_files` (no request-role grants); served with `nosniff` + `default-src 'none'; sandbox`; brand logos only to their owner; same-origin check and 30 uploads/h per user; files removed with the account | `tests/unit/uploads.test.ts`, `tests/db/account.test.ts`, E2E `uploads.spec.ts` |
| Privacy rights (KVKK / GDPR) | "Download my data" JSON export (own data under RLS; no hashes, secrets or tokens; 5/h); permanent account deletion confirmed by email + password, cascading to all user data and uploaded files; essential-cookies-only notice | `tests/db/account.test.ts`, E2E `privacy.spec.ts` |
| Outbound fetches (brand import) | Only http(s) on ports 80/443, no credentials; every resolved address must be public (private, loopback, link-local/metadata, CGNAT, multicast, documentation, IPv4-mapped/NAT64 forms blocked), checked inside the socket's DNS lookup so there's no rebinding window; redirects (≤3) re-validated; 8 s / 1.5 MB limits; HTML only; 20/h per user | `tests/unit/brand-import.test.ts`, E2E `showcase.spec.ts` |
| Presentation links | 122-bit random token; read only through `shared_campaign()` (no brand voice, no email); revocable; `noindex` + disallowed in robots.txt | `tests/db/showcase.test.ts`, E2E |
| Public demo | Same-origin only, CAPTCHA when configured, 3 runs per IP per day and a shared daily cap (40) checked before the provider is called; small body limit; nothing stored | E2E `showcase.spec.ts` |
| Challenges | No write grants; entries validated by trigger (open window, format) and limited to one per member; admin create/delete audited, delete needs step-up | `tests/db/showcase.test.ts`, E2E `admin.spec.ts` |
| Cron endpoint | `POST /api/cron/digest` returns 404 unless `CRON_SECRET` is set; bearer secret compared in constant time; idempotent per member (one digest per six days); digest is opt-in and links to the opt-out | E2E `engagement.spec.ts`, `tests/db/engagement.test.ts` |
| Status & health | `/status` and `/api/health` expose only booleans, latency and anonymous aggregates via `public_status()`; never configuration values | `tests/db/engagement.test.ts`, E2E |
| Accessibility | axe-core WCAG 2.1 A/AA audit of 18 pages in CI; colour tokens tuned to 4.5:1 | E2E `a11y.spec.ts` |
| Link visitors (feedback, polls, brand guides) | No account and no table grants: visitors act only through `SECURITY DEFINER` functions keyed by the 122-bit link token; feedback 20/h and votes 60/h per IP; voters are an HMAC of IP + browser + poll (one vote, nothing identifying stored); suspended owners' links stop working; pages are `noindex` | `tests/db/studio-tools.test.ts`, E2E `studio-tools.spec.ts` |
| Post designer | Photos are drawn on a canvas in the browser and never uploaded | code review |
| Offline cache | Service worker touches same-origin GETs only (never `/api/` or `/media/`); private pages (library) are cached separately and cleared on sign-out and whenever the sign-in page opens | E2E `studio-tools.spec.ts` |
| Shell-free hosting | `INITIAL_ADMIN_EMAIL` grants admin only to a verified account and only while no admin exists (audited), so it can't add admins later; backups via `POST /api/cron/backup` need `CRON_SECRET` (constant-time); the bundle never contains `.env.local`, local data or tests, and keeps `DATA_DIR` outside `public_html` (packager refuses otherwise); a PID lock stops a second process from opening (and corrupting) the embedded database | `tests/db/hosting.test.ts`, packager smoke test |
| Microphone | `Permissions-Policy: microphone=(self)` for dictation; speech recognition runs in the browser — the app never receives audio | code review |
| Shared content | Posts are snapshots of the author's **own** asset (checked in RLS); comments and captions rendered as text; 3D scenes re-validated and number-clamped before WebGL renders them; `next` after sign-in goes through `safeRedirectPath` | `tests/unit/community.test.ts`, E2E `community.spec.ts` |

## Production checklist

- [ ] Backups: schedule `npm run db:backup` (embedded) or `pg_dump` (PostgreSQL) and copy `DATA_DIR/uploads`; test a restore with `npm run db:restore`.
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
