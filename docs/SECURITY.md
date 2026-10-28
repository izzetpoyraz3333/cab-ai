# Security

## Controls in place

| Threat | Control | Verified by |
| --- | --- | --- |
| Broken access control / cross-user leakage | RLS on every table; DAL filters by session user id; linked-resource ownership in RLS `with check` and in RPCs | `tests/db/rls.test.ts`, `tests/db/usage.test.ts` |
| Privilege escalation | Column grants block editing `plan_id`/`is_suspended`; `user_roles` not writable by clients; admin checked server-side via `is_admin()` | `tests/db/rls.test.ts` |
| Credit bypass / double charging | Costs from `ai_features`, RPCs executable only by service role, row lock, unique idempotency keys | `tests/db/usage.test.ts`, `tests/unit/generation.test.ts` |
| Excessive API usage | Per-user ≤10 generations/min and ≤3 concurrent, enforced in Postgres (works across instances); monthly quota | `tests/db/usage.test.ts` |
| Open redirect | `safeRedirectPath` on `next` params and the auth callback | `tests/unit/security.test.ts`, E2E |
| Filter injection | User search is stripped of PostgREST syntax before `ilike` | `tests/unit/security.test.ts` |
| Prompt injection | User text delimited and declared as data; tag-closing sequences stripped; assistant tools are read-only, enum-selected and RLS-scoped; model output never becomes URLs | `tests/unit/ai.test.ts`, `tests/unit/security.test.ts` |
| Untrusted model output | Zod validation of every response and of stored content before rendering | `tests/unit/validation.test.ts` |
| XSS | No `dangerouslySetInnerHTML`; all content rendered as text | code review |
| Secrets exposure | Secrets server-only (`server-only` imports, no `NEXT_PUBLIC_`); env errors name variables, never values; admin UI shows booleans only | code review |
| Account enumeration | Generic login error; identical reset-password response | code review |
| Oversized payloads | JSON body caps on API routes; DB check constraints on lengths and JSON size | code review |
| SSRF | No server-side URL fetching; brand website is stored, never visited | code review |
| Caching private data | Proxy sets `private, no-store` on protected routes; no `use cache` on user data | code review |

## Assumptions and limitations

- **Brute-force on login** relies on Supabase Auth's built-in rate limits. Review them in the Supabase dashboard; add CAPTCHA (Supabase supports hCaptcha/Turnstile) before public launch.
- **Contact form** has a honeypot and DB constraints but no rate limit; add one (or CAPTCHA) if abused.
- **Plan-limit triggers** can be exceeded by one under truly concurrent inserts.
- **Admin role** is granted manually via SQL. There is no UI for it, by design.
- **Request disconnect** aborts the provider call when the runtime propagates `request.signal`; otherwise the job finishes and is saved. Stale jobs are refunded after 10 minutes either way.
- **Legal pages** are drafts and must be reviewed before launch.
- Supabase-side behaviour (PostgREST, GoTrue) is not exercised by the PGlite tests; the authenticated E2E suite covers it once a test project exists.
