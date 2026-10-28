# VYRA AI

An AI creative workspace: define a brand once, generate on-brand marketing campaigns and
art-directed image prompts, and keep every result organised in projects and a searchable library.

**Stack:** Next.js 16 (App Router, Cache Components) · React 19 · TypeScript (strict) · Tailwind CSS v4 ·
Radix primitives · PostgreSQL (self-hosted, RLS) or embedded PGlite · own Node.js auth · Google Gemini ·
Zod · Vitest · Playwright

The backend is self-contained: no third-party auth or database service. Accounts, sessions, 2FA,
Google sign-in, rate limiting and email all run inside this app against your own PostgreSQL.

## Features

| Area | What it does |
| --- | --- |
| Campaign Studio | Brief → structured campaign (concept, headlines, primary text, CTAs, platform adaptations, creative direction). Edit, regenerate, favorite, save to project, export .txt/.json. |
| Visual Lab | Builds detailed prompts for image generators. **Does not render images** — no image provider is connected, and the UI says so. |
| Brand Intelligence | Brand profiles (voice, audience, colours, preferred/forbidden phrases) injected into every generation. |
| Projects, Library, Favorites, History | Persistent organisation with search, filters, pagination, archive/restore. |
| Prompt Library | Curated + private templates with safe `{{variable}}` substitution and live preview. |
| Assistant | Bounded tool router: recommends tools, drafts briefs, finds/summarises *your own* saved content. Read-only. |
| Credits | Server-authoritative monthly credits with reservation, refunds, idempotency and rate limits in Postgres. |
| Accounts | Email + password (verified email), Google sign-in, password reset, TOTP two-factor with recovery codes, sign out everywhere. |
| Admin | Live metrics, users (plan, suspension, sign-in block, session revocation), admins with mandatory 2FA and 15-minute step-up, plans & feature costs, security overview, append-only audit log. |
| Billing | Demo state only. No payment provider is connected and no card data is collected. |
| Languages | Full interface in **English and Turkish** (switcher in header, sidebar and settings; auto-detected from the browser; `/tr` and `/en` links). |

## Getting started (zero configuration)

```bash
npm install
npm run dev                     # http://localhost:3000
```

With no `.env.local` the app runs fully on your machine:

- **Database:** embedded PostgreSQL (PGlite) in `.data/pglite`, created and migrated on first request.
- **Email:** verification and reset links are printed to the dev-server console.
- **AI:** disabled with a clear message until `GEMINI_API_KEY` is set.

Then:

1. Register at `/register`, open the confirmation link from the console, sign in.
2. Stop the dev server and make yourself the first administrator:
   ```bash
   npm run admin:grant -- you@example.com
   ```
3. Start it again and open `/admin` — you'll be asked to set up an authenticator app (required for admins).

> The embedded database is single-process: stop the app before running `db:migrate` or `admin:grant` against it.

## Production

1. **PostgreSQL 15+** you control (managed or self-hosted). Create an empty database and set
   `DATABASE_URL`. TLS is required by default (`DATABASE_SSL=require` verifies the certificate).
2. `npm run db:migrate` (or `DB_AUTO_MIGRATE=true` to migrate on start; runs are serialised with an advisory lock).
3. `APP_SECRET` — 32+ random characters. Required; the app refuses to start auth without it in production.
4. `SMTP_URL` + `MAIL_FROM` — real email delivery over TLS.
5. `NEXT_PUBLIC_SITE_URL=https://your-domain` — enables `__Host-` secure cookies and HSTS.
   Behind a TLS-terminating proxy set `FORCE_HTTPS=true` to redirect plain HTTP.
6. Optional: Google sign-in, Turnstile CAPTCHA, Gemini (see the table below).
7. `npm run build && npm start`, then `npm run admin:grant -- you@example.com`.

The embedded database also works in production for a **single** long-running server with a
persistent disk (`DATA_DIR`). Use an external PostgreSQL for serverless or multiple instances.

### Google sign-in

Google Cloud Console → APIs & Services → Credentials → *OAuth client ID* (Web application).
Authorised redirect URI: `{NEXT_PUBLIC_SITE_URL}/api/auth/google/callback`. Set `GOOGLE_CLIENT_ID`
and `GOOGLE_CLIENT_SECRET`; the button appears automatically. Only Google accounts with a verified
email can sign in; an existing account with the same email is linked.

### Gemini

Create an API key in Google AI Studio and set `GEMINI_API_KEY`. `GEMINI_MODEL` defaults to
`gemini-flash-latest`; pin a specific model for reproducible output.

### Environment variables

| Variable | Where | Required for |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | public | Email links, OAuth redirect, secure cookies |
| `APP_SECRET` | **server only** | Production (2FA encryption, signed OAuth state) |
| `DATABASE_URL`, `DATABASE_SSL` | **server only** | External PostgreSQL (else embedded) |
| `DB_AUTO_MIGRATE`, `DATA_DIR` | server | Optional |
| `SMTP_URL`, `MAIL_FROM` | **server only** | Email delivery (else console in dev) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | **server only** | Google sign-in |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY` | public + **server only** | CAPTCHA on auth and contact forms |
| `GEMINI_API_KEY` | **server only** | All AI features |
| `GEMINI_MODEL`, `AI_TIMEOUT_MS`, `FORCE_HTTPS` | server | Optional tuning |

Never prefix a secret with `NEXT_PUBLIC_`. `.env*` files and `.data/` are git-ignored (except `.env.example`).

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run db:migrate` | Apply pending migrations (external or embedded database) |
| `npm run admin:grant -- <email>` | Grant the admin role to a registered account (audited) |
| `npm run lint` | ESLint |
| `npm run typecheck` | Route type generation + `tsc --noEmit` |
| `npm test` | Vitest: unit, component and **database tests** (real migrations + RLS on PGlite) |
| `npm run test:e2e` | Playwright (builds and starts the app on a fresh embedded DB). First run: `npx playwright install chromium` |
| `npm run check` | lint + typecheck + tests |

Authenticated E2E specs run only when `E2E_USER_A_EMAIL/PASSWORD` and `E2E_USER_B_EMAIL/PASSWORD`
point to confirmed accounts on a **test** deployment.

### Manual smoke test with a real provider

1. Set `GEMINI_API_KEY` in `.env.local`, `npm run dev`.
2. Register, confirm email (console link), sign in.
3. Create a brand, then generate a campaign that uses it — check the forbidden phrases are absent.
4. Visit History: the job shows **Succeeded** and the credit cost; Usage shows the debit.
5. Temporarily set an invalid `GEMINI_API_KEY`, generate again: you should see a clear error and History
   should show the job as failed with 0 credits (refunded).

## Image generation

Not connected. To add it: choose a provider, add an adapter beside `src/lib/ai/providers/gemini.ts`,
file storage with per-user paths, an `ai_features` row for its cost, and flip
`isImageAIConfigured()` in `src/lib/ai/provider.ts`.

## Troubleshooting

- **No confirmation email** — without `SMTP_URL`, the link is printed in the terminal running `npm run dev`.
  In production without SMTP nothing is sent (logged as an error).
- **“APP_SECRET must be set in production”** — set it (32+ random characters) before `npm start`.
- **Google button missing** — both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` must be set; restart after editing env.
- **Migration checksum mismatch** — an applied migration file was edited. Restore it and add a new migration instead.
- **Start over locally** — stop the app and delete `.data/`.
- **Windows path with non-ASCII characters** — supported; builds and tests run from such paths.

## Documentation

`docs/ARCHITECTURE.md` · `docs/DATABASE_SCHEMA.md` · `docs/SECURITY.md` · `docs/IMPLEMENTATION_STATUS.md` · `docs/PROJECT_PLAN.md`
