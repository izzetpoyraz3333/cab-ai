# Database schema

PostgreSQL 15+ (external, via `DATABASE_URL`) or the embedded PGlite database (`DATA_DIR/pglite`).
Ordered SQL files in `database/migrations/` are applied by `src/lib/db/migrator.mjs` — from
`npm run db:migrate`, on start with `DB_AUTO_MIGRATE=true`, or automatically in embedded mode.
The runner records each file's SHA-256 in `public.schema_migrations`, refuses to run if an applied
file changed, applies each pending file in its own transaction, and serialises concurrent runs with
`pg_advisory_lock`. Row types: `src/lib/db/types.ts`.

## Roles and request context

| Role | Used for |
| --- | --- |
| owner (connection user) | Migrations and `asService` — trusted server code that has already authorised the caller |
| `authenticated` | Every signed-in request (`asUser`); RLS applies |
| `anon` | Anonymous requests (`asAnon`), e.g. the contact form |
| `service_role` | Kept for SQL-level tests of service-only functions |

At the start of each transaction `src/lib/db` sets `request.jwt.claim.sub` (user id) and
`request.jwt.claims` (`{"sub", "aal"}`) with `set_config(..., true)` and then `set local role`.
`auth.uid()` and `auth.jwt()` read those settings, so RLS policies and `mfa_satisfied()` work the
same on every driver.

## `auth` schema (private — no grants to request roles)

| Table | Purpose |
| --- | --- |
| `auth.users` | Email (lower-case, unique), scrypt `password_hash` (null for Google-only), `email_verified_at`, `banned_until`, `last_sign_in_at`, `raw_user_meta_data` |
| `auth.identities` | Linked Google accounts (`provider`, `provider_user_id` unique) |
| `auth.sessions` | `id` = SHA-256 of the cookie token, `aal`, `mfa_verified_at`, expiry, IP, user agent |
| `auth.mfa_factors` | TOTP factor: AES-GCM-encrypted secret, status, `last_used_step` (replay guard); one verified per user |
| `auth.recovery_codes` | SHA-256 of single-use 2FA recovery codes |
| `auth.one_time_tokens` | Hashed email-verification / password-reset tokens with expiry and `used_at` |
| `auth.rate_limits` | Fixed-window counters keyed by hashed email/IP |

Functions: `auth.uid()`, `auth.jwt()`, `auth.hit_rate_limit(key, limit, window_seconds)` (owner only).

## Application tables (`public`, RLS on all)

| Table | Purpose | Client access (RLS) |
| --- | --- | --- |
| `plans` | Plan entitlements (credits, brand/project limits) | read: everyone |
| `ai_features` | Per-feature credit cost + enabled flag | read: everyone |
| `profiles` | 1:1 with `auth.users`; plan, suspension, display name, email copy | read own; update only `display_name`, `avatar_url`, `locale` (column grants) |
| `user_roles` | `admin` role grants | read own; no writes |
| `brands` | Brand profiles | full CRUD on own |
| `projects` | Groups of work; `active`/`archived` | CRUD on own; linked brand must be own |
| `campaigns` | Brief (`input_data`) + status | CRUD on own; linked project/brand must be own |
| `generated_assets` | Library items (campaign, visual_prompt, assistant_note) | read/delete own; update `title, content, search_text, project_id, is_favorite`; **insert only via RPC** |
| `prompt_templates` | `system` (curated) or `private` templates | read system + own; CRUD own private |
| `generation_jobs` | One row per AI request | read own; writes only via RPC |
| `usage_ledger` | Credit debits/refunds | read own; writes only via RPC |
| `contact_messages` | Public contact form | insert only; no reads |
| `admin_audit_logs` | Admin actions (append-only trigger) | none (server only) |
| `schema_migrations` | Applied migrations + checksums | none |

## Credit accounting

- Period = calendar month (UTC), stored as `usage_ledger.period`.
- `reserve` row: `units = cost` at start. `release` row: `units = -cost`, same period, on refund.
- Used = `sum(units)` for user + period. Idempotency keys (`reserve:<job>`, `release:<job>`) are unique.
- `generation_jobs (user_id, idempotency_key)` is unique → client retries replay the same job.

## RPCs

| Function | Executable by | Notes |
| --- | --- | --- |
| `reserve_generation(user, feature, key, provider, model, meta)` | server (owner) | `SELECT … FOR UPDATE` on profile; idempotent replay; suspension, feature flag, ≤3 running, ≤10/min, quota; cost read from `ai_features` |
| `complete_generation(job, …asset)` | server (owner) | Re-checks project/brand/campaign ownership; inserts asset |
| `fail_generation(job, code, refund)` | server (owner) | Idempotent refund |
| `_expire_stale_jobs` / `_release_reservation` | internal | Jobs running >10 min are failed and refunded |
| `get_my_usage()` | authenticated | Caller's RLS |
| `admin_usage_summary(days)` | server (owner) | Aggregates for the admin panel |
| `is_admin()` | authenticated | `security definer`, reads `user_roles` |

## Triggers

`handle_new_user` (profile on sign-up, idempotent), `handle_user_email_change`, `set_updated_at`,
`enforce_plan_limit` (brands/projects per plan; may exceed by one under concurrent inserts),
`user_roles_protect_last_admin` (the last admin can't be removed), `admin_audit_logs_append_only` /
`admin_audit_logs_no_truncate` (audit log is immutable).

## 2FA enforcement

`mfa_satisfied()` is true when the user has no verified factor or the session is aal2. Restrictive
policies on every user-data table require it, so a password-only session of a 2FA user sees nothing.

## Changing the schema

Add a new, numerically ordered file `database/migrations/YYYYMMDDHHMMSS_name.sql`; never edit an
applied migration (the checksum check will stop every deploy). Update `src/lib/db/types.ts` and this
document, and add a test in `tests/db/` — the test harness applies the real migrations to PGlite.
