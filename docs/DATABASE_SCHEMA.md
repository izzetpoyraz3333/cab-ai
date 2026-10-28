# Database schema

Source of truth: `supabase/migrations/*.sql` (applied in filename order). Types mirror it in
`src/lib/supabase/database.types.ts`. All tables have RLS enabled.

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
| `admin_audit_logs` | Admin actions | none (service role only) |

## Credit accounting

- Period = calendar month (UTC), stored as `usage_ledger.period`.
- `reserve` row: `units = cost` at start. `release` row: `units = -cost`, same period, on refund.
- Used = `sum(units)` for user + period. Idempotency keys (`reserve:<job>`, `release:<job>`) are unique.
- `generation_jobs (user_id, idempotency_key)` is unique → client retries replay the same job.

## RPCs

| Function | Executable by | Notes |
| --- | --- | --- |
| `reserve_generation(user, feature, key, provider, model, meta)` | service_role | `SELECT … FOR UPDATE` on profile; idempotent replay; suspension, feature flag, ≤3 running, ≤10/min, quota; cost read from `ai_features` |
| `complete_generation(job, …asset)` | service_role | Re-checks project/brand/campaign ownership; inserts asset |
| `fail_generation(job, code, refund)` | service_role | Idempotent refund |
| `_expire_stale_jobs` / `_release_reservation` | internal | Jobs running >10 min are failed and refunded |
| `get_my_usage()` | authenticated | Caller's RLS |
| `admin_usage_summary(days)` | service_role | Aggregates for the admin panel |
| `is_admin()` | authenticated | `security definer`, reads `user_roles` |

## Triggers

`handle_new_user` (profile on sign-up, idempotent), `handle_user_email_change`, `set_updated_at`,
`enforce_plan_limit` (brands/projects per plan; may exceed by one under concurrent inserts).

## Changing the schema

Add a new migration file (never edit applied ones in production), update the types file and this
document, and add a test in `tests/db/`.
