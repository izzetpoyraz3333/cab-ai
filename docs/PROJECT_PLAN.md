# VYRA AI — Project Plan

## Starting condition (2026-10-28)

Empty workspace. Scaffolded with `create-next-app@16.4.3` (App Router, TypeScript strict,
Tailwind v4, ESLint, `src/` dir). Next 16 ships with `cacheComponents` and
`partialPrefetching` enabled; we keep them and structure request-time UI behind `<Suspense>`.

No Gemini key, Docker, or local Postgres exist on the dev machine. The backend is
self-contained: its own auth and PostgreSQL schema, running on an external PostgreSQL or on
**PGlite** (Postgres compiled to WASM), which also runs the real migrations in tests.

## Scope of the first release

| Area | Status target |
| --- | --- |
| Marketing site (home, features, pricing, about, contact, legal) | Complete |
| Own auth (email+password, Google, TOTP 2FA, sessions, rate limits) | Complete |
| App shell (sidebar, mobile nav, user menu, credit meter) | Complete |
| Campaign Studio (form → Gemini → validated JSON → saved asset) | Complete; needs `GEMINI_API_KEY` |
| Brands, projects, library, history, favorites | Complete |
| Visual Lab (AI prompt builder; no image rendering) | Prompt builder complete; image API not connected |
| Prompt library (system + private templates, safe variables) | Complete |
| Assistant (bounded tool router) | Complete, read-only tools |
| Usage ledger, quotas, idempotency, rate limits (in Postgres) | Complete |
| Admin (metrics, users, plans, providers, audit log) | Complete |
| Billing | Demo state only, no payment provider connected |

## Phases

0. Discovery & plan ✅
1. Foundation, design tokens, UI primitives, marketing site
2. App shell & route protection
3. Auth, migrations, RLS (moved from a hosted provider to the self-contained backend)
4. AI provider layer + Campaign Studio end to end
5. Brands, projects, library, favorites, history
6. Visual Lab, prompt library
7. Usage accounting, admin, audit log
8. Billing (deferred until a provider is chosen and approved)
9. QA: lint, typecheck, unit + DB + E2E tests, build, docs

## External configuration required

- `APP_SECRET`, `SMTP_URL`, optionally `DATABASE_URL` (see README → Production)
- Gemini API key
- Optional: Google OAuth client, Cloudflare Turnstile keys
