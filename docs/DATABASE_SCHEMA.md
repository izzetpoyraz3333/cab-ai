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
| `auth.mfa_factors` | Second factor: `totp` (AES-GCM-encrypted secret, `last_used_step` replay guard) or `email` (codes by email); one verified per user |
| `auth.recovery_codes` | SHA-256 of single-use 2FA recovery codes |
| `auth.one_time_tokens` | Hashed email-verification / password-reset tokens with expiry and `used_at` |
| `auth.email_codes` | Six-digit codes for email verification, password reset and email 2FA: HMAC (keyed with `APP_SECRET`, bound to user + purpose), expiry (30/15/10 min), `attempts` (dead after 5 wrong), single-use; one live code per user and purpose |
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
| `generated_assets` | Library items (campaign, visual_prompt, assistant_note, scene_3d) | read/delete own; update `title, content, search_text, project_id, is_favorite`; **insert only via RPC** |
| `prompt_templates` | `system` (curated), `private` or `public` (shared) templates; `like_count`, `fork_count`, `comment_count`, `source_template_id`, `published_at`, `hidden_at` | read system + public (not hidden, author active) + own; CRUD own private/public; counters and `hidden_at` not writable (column grants) |
| `generation_jobs` | One row per AI request | read own; writes only via RPC |
| `usage_ledger` | Credit debits/refunds | read own; writes only via RPC |
| `contact_messages` | Public contact form | insert only; no reads |
| `admin_audit_logs` | Admin actions (append-only trigger) | none (server only) |
| `schema_migrations` | Applied migrations + checksums | none |

## Community

| Table / view | Purpose | Access (RLS) |
| --- | --- | --- |
| `profiles.username`, `bio`, `follower_count`, `following_count` | Public identity; username auto-generated, unique, `^[a-z0-9_]{3,24}$` | owner updates username/bio; counts by trigger only |
| `profile_cards` (view) | Public author data — **no email, plan or suspension**; suspended users excluded | read: everyone. Visitors have no access to `profiles` itself |
| `community_posts` | Published **snapshot** of one of the author's own assets (campaign, image prompt, 3D scene); one post per asset | read: everyone (not hidden, author active) + own; insert only for own assets; edit/delete own |
| `prompt_likes`, `post_likes` | One like per user and target | read/delete own; insert only on visible public content |
| `comments` | On posts or shared prompts, 1–1000 chars | read: everyone (not hidden); insert on visible targets; delete own |
| `follows` | Follower graph (no self-follow) | read: everyone; insert/delete own; only active users can be followed |
| `notifications` | Like, comment, follow and save events | read own; update only `read_at`; **written only by triggers** |
| `reports` | One report per user and target, with a reason | insert own; nobody reads through the API (admins via the server) |
| `challenges` | Themed challenge (EN/TR title and brief, format, `starts_at`–`ends_at`, ≤ 60 days) | read: everyone; **no write grants** — admins create/delete through the server, audited |
| `community_posts.challenge_id` | Entry into a challenge, set once at publish time (insert-only column grant) | trigger `check_challenge_entry`: challenge open and format matches; unique `(challenge_id, user_id)` = one entry per member |
| `profiles.digest_opt_in`, `digest_sent_at` | Weekly digest consent (off by default) and last send | owner updates `digest_opt_in` only; `digest_sent_at` written by the server |
| `community_posts.pinned` | Shown first on the author profile | owner updates; trigger `enforce_pin_limit` allows at most three |
| `share_feedback` | Client comments (per slide 1–7) and approvals on a share link; ≤ 200 per link; deleted with the link | owner reads/deletes; visitors write through `share_feedback_add()` and read through `share_feedback_list()` |
| `polls`, `poll_votes` | Headline polls (2–8 options, ≤ 100 per user) and one vote per voter hash (changeable) | owner manages polls; no grants on votes — visitors vote through `poll_vote()` and read counts through `poll_public()` |
| `brand_guides` | Shareable brand guide link (token, view count), one per brand | owner creates/revokes; visitors read through `brand_guide()` |
| `campaigns.workflow_stage` | Board column: draft, review, approved, published | owner updates |
| `media_files` | Uploaded images (`kind` avatars/logos, random `name`, WebP `bytes` ≤ 5 MB) when `UPLOAD_STORAGE=database` — hosts without a persistent disk | no grants: only the server, after authorising, reads/writes |
| `share_links` | Presentation link for one of the owner's **campaigns**: random 32-hex `token`, `view_count` | read/delete own; insert own campaigns only (only `asset_id` is writable); visitors read through `shared_campaign(token)` |

Functions: `is_active_author(uuid)`, `recent_like_counts(target, days)` (counts only — likes stay
private; used for "trending"), `notify(...)` and the counter triggers (`on_prompt_like`, `on_post_like`,
`on_comment`, `on_follow`, `on_prompt_fork`), all `SECURITY DEFINER` with an empty `search_path`.
Moderation sets `hidden_at` (reversible) and every decision is written to the audit log.

`shared_campaign(token)` (`SECURITY DEFINER`, anon + authenticated) returns only the campaign, the
brand's name and colours and the author's public card, and counts the view; it returns null for a
malformed or revoked token, a deleted asset or a suspended author. The likes on challenge entries
are the votes: the winner of a finished challenge is its most-liked entry (earliest on a tie).

`remix_tree(template)` returns the public lineage of a prompt (root and descendants, depth ≤ 6, ≤ 60
nodes; private remixes and hidden or suspended content excluded). `public_status()` returns
anonymous aggregates only (generation counts and median time for 24 h, posts in 7 days, member count)
for the `/status` page.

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
