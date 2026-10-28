# Implementation status — 2026-10-28

Legend: ✅ implemented and verified locally · 🟡 implemented, needs external services to verify end to end · ⛔ not implemented

| Area | Status | Notes |
| --- | --- | --- |
| Marketing site (/, features, pricing, about, contact, privacy, terms, 404, 403) | ✅ | E2E: loads, 404, mobile nav, no horizontal overflow |
| Design system & primitives | ✅ | Tokens in `globals.css`; dark only |
| Self-hosted database (PostgreSQL or embedded PGlite) + migrator | ✅ | Real migrations in every DB test and in E2E (fresh embedded DB per run); `db:migrate` smoke-tested |
| Email + password auth (register, verify, login, logout, forgot/reset, change, sign out everywhere) | ✅ | Registration and unverified/incorrect sign-in verified by E2E against the real embedded DB |
| Google sign-in (OAuth + PKCE) | 🟡 | State signing and ID-token validation unit-tested; forged/unconfigured flows E2E-tested; live run needs a Google OAuth client |
| Two-factor auth (TOTP + recovery codes), DB-level enforcement | ✅ | RFC 6238 vectors, replay guard, encryption, restrictive RLS tested |
| Rate limits, Turnstile, CSRF, security headers | ✅ / 🟡 | Rate limiter and headers tested; Turnstile needs keys |
| Transactional email | 🟡 | Console output in dev verified; SMTP needs a server |
| Route protection (proxy + DAL) | ✅ | Anonymous redirects verified |
| Database schema, RLS, triggers | ✅ | PGlite tests on the real migrations |
| Credit accounting (reserve/complete/fail, idempotency, quotas, rate limits) | ✅ | PGlite + orchestrator unit tests |
| AI provider layer (Gemini) | 🟡 | Error mapping, schema conversion and prompts unit-tested; **not called against the live API** (no key) |
| Campaign Studio, Visual Lab prompt builder, Assistant | 🟡 | Full UI + API; need `GEMINI_API_KEY` for a real run |
| Image generation | ⛔ | No provider chosen; UI states this clearly |
| Brands, projects (archive/restore), library, favorites, history, campaigns | ✅ / 🟡 | SQL + RLS tested; signed-in UI flows covered by the authenticated E2E suite once test accounts exist |
| Prompt library + safe substitution | ✅ | Component test for the runner |
| Usage page, billing (demo state) | ✅ | Billing intentionally has no payment provider |
| Admin (overview, users, sessions, security, usage, projects, providers, plans, system/audit) | ✅ / 🟡 | Guards, last-admin and audit triggers DB-tested; `admin:grant` smoke-tested |
| Stripe / subscriptions | ⛔ | Requires provider choice and approval |
| Brand logo upload (file storage) | ⛔ | Planned |
| English / Turkish interface | ✅ | Every page, form, validation message, toast, API error, email and admin screen |
| Authenticated E2E suite | 🟡 | Written; skipped until test accounts are configured |

## Checks run on 2026-10-28

See the final section of the latest commit message / report for exact numbers:

- `npm run lint` — pass
- `npm run typecheck` — pass
- `npm test` — unit, component, i18n and PGlite database tests: all pass
- `npm run build` — pass
- `npx playwright test` — all pass except the 4 authenticated specs (skipped: no test accounts)
- `npm audit` — 0 vulnerabilities

## Next steps

1. Set `APP_SECRET`, `NEXT_PUBLIC_SITE_URL`, `SMTP_URL`, and (for multi-instance) `DATABASE_URL`.
2. Register, then `npm run admin:grant -- you@example.com`; enrol 2FA on first `/admin` visit.
3. Add `GEMINI_API_KEY` and run the manual smoke test in the README.
4. Optional: Google OAuth client, Turnstile keys.
5. Decide on billing (e.g. Stripe test mode) and an image provider.
