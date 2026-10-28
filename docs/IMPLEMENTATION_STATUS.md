# Implementation status — 2026-10-28

Legend: ✅ implemented and verified locally · 🟡 implemented, needs external services to verify end to end · ⛔ not implemented

| Area | Status | Notes |
| --- | --- | --- |
| Marketing site (/, features, pricing, about, contact, privacy, terms, 404, 403) | ✅ | E2E: loads, 404, mobile nav, no horizontal overflow |
| Design system & primitives | ✅ | Tokens in `globals.css`; dark only |
| Supabase SSR auth (register, login, logout, forgot/reset, callback, global sign-out) | 🟡 | Validation verified by E2E; live auth needs a project |
| Route protection (proxy + DAL) | ✅ / 🟡 | Anonymous redirects verified; signed-in flows need a project |
| Database schema, RLS, triggers | ✅ | 36 PGlite tests on the real migrations |
| Credit accounting (reserve/complete/fail, idempotency, quotas, rate limits) | ✅ | PGlite + orchestrator unit tests |
| AI provider layer (Gemini) | 🟡 | Error mapping, schema conversion and prompts unit-tested; **not called against the live API** (no key) |
| Campaign Studio | 🟡 | Full UI + API; needs Gemini + Supabase for a real run |
| Visual Lab prompt builder | 🟡 | Same as above |
| Image generation | ⛔ | No provider chosen; UI states this clearly |
| Brands, projects (archive/restore), library, favorites, history, campaigns | 🟡 | Needs Supabase |
| Prompt library + safe substitution | ✅ / 🟡 | Component test for the runner; data needs Supabase |
| Assistant (bounded tool router) | 🟡 | Needs Gemini + Supabase |
| Usage page, billing (demo state) | 🟡 | Billing intentionally has no payment provider |
| Admin (overview, users, usage, projects, providers, plans, system/audit) | 🟡 | Needs service role key |
| Stripe / subscriptions | ⛔ | Requires provider choice and approval |
| Brand logo upload (Storage) | ⛔ | Planned |
| English / Turkish interface | ✅ | Every page, form, validation message, toast, API error and admin screen; E2E-tested |
| Authenticated E2E suite | 🟡 | Written; skipped until test users are configured |

## Checks run on 2026-10-28

- `npm run lint` — pass
- `npm run typecheck` — pass
- `npm test` — 103/103 pass (unit, component, i18n, PGlite database)
- `npm run build` — pass
- `npx playwright test` — 16 passed (incl. 5 language tests), 4 skipped (authenticated, no test project)
- `npm audit --omit=dev` — 0 vulnerabilities (after upgrading zod to 4.6.7)

## Next steps

1. Create a Supabase project, apply migrations, set env vars, grant yourself admin.
2. Add `GEMINI_API_KEY` and run the manual smoke test in the README.
3. Create two test users and run the authenticated E2E suite.
4. Decide on billing (e.g. Stripe test mode) and an image provider.
