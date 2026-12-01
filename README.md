# Cab Ai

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
| 3D Lab | Text → 3D scene composed from primitives, rendered live in the browser (three.js: orbit, zoom, auto-rotate), exported as **.glb**, plus a mesh prompt for dedicated text-to-3D generators. No mesh-generation provider is connected, and the UI says so. |
| Prompt Library | Curated (EN/TR, incl. 3D and video) + private or **public** templates with safe `{{variable}}` substitution and live preview. |
| Community | Public profiles (`/u/username`), shared prompts sorted by most liked / trending this week / newest, likes, comments, "save to my prompts", follows and a following feed, a showcase of shared campaigns, image prompts and 3D scenes, notifications, reporting. |
| Moderation | Admin queue of reports; hide content (reversible) or suspend a user; every decision is audited. |
| Collections & discovery | Save prompts/posts to private or public collections; remix chain ("Remix of …"); profile badges; sitemap, robots.txt and generated share images (Open Graph) for community pages. |
| Brand voice check | Paste copy → brand-match score, strengths, quoted issues with fixes, and a rewrite. Banned phrases are found by an exact server-side scan (and cap the score), not only by the AI. |
| Campaign localisation | Adapt any saved campaign to another language (idioms, references, CTAs) as a new library item. |
| Content calendar | Monthly plan of entries (platform, status, notes) linked to library items. |
| Ad previews | Every campaign is shown in generic feed, story, professional and microblog frames (variation and palette switcher, caption fold, 280-character check). |
| Presentation links | Share a campaign as a read-only slide deck at `/share/<token>` (not indexed, view count, revocable) and save it as PDF from the browser. |
| Brand from website | Paste a URL: name, description, language, colours and fonts are read from the public page (no AI, SSRF-safe fetch) and pre-fill the brand form. |
| Challenges | Themed community challenges with a live countdown, entries from the share dialog, a likes leaderboard and a winner badge; admins create them. |
| Live demo | A no-account campaign demo on the home page (CAPTCHA when configured, 3 per visitor per day, 40 per day in total; nothing stored). |
| AR & USDZ | 3D scenes also export as **.usdz** and open in AR (iOS Quick Look, Android WebXR) where the device supports it. |
| Engineering & status pages | `/built` explains the architecture, security layers and testing; `/status` shows live component state and 24-hour aggregates; `GET /api/health` for uptime monitors. |
| Productivity | Getting-started checklist, brief templates, word-level version compare, keyboard shortcuts (`?` for help, `G` + letter to jump), live notification badge. |
| Community extras | Pin up to three posts to your profile, remix tree on shared prompts, opt-in weekly digest email (`POST /api/cron/digest` with `CRON_SECRET`). |
| Post designer | Your own photo + a template + the campaign headline on a canvas, exported as PNG (feed 1080×1080, story 1080×1920, link 1200×627). The photo never leaves the browser. |
| Client feedback | Clients comment on any slide of a presentation link or approve the campaign — no account; the owner is notified. |
| Headline polls | A/B vote links for a campaign's headlines with live results; close or reopen voting. |
| Brand guide | A shareable, printable page generated from a brand profile: colours (with contrast), fonts, voice, words to use and avoid. |
| Planning | Campaign board (Draft → In review → Approved → Published, drag or "Move to"), calendar export to Google/Apple/Outlook (.ics). |
| Palette & stats | Colour harmonies and a WCAG contrast matrix from brand colours; personal stats (generations per month, credits, reach, top posts). |
| Search & tags | One search box for prompts, shared work, people and collections; `#tag` pages and popular tags. |
| Offline | Service worker: the app and previously opened pages (incl. the library) open offline; private copies are cleared on sign-out. |
| Voice & install | Dictate briefs with the browser's speech recognition; installable as an app (web manifest, icons). |
| Profile photos & brand logos | Uploads re-encoded to WebP with metadata stripped; logos visible only to their owner. |
| Privacy | Download all your data (JSON), permanently delete your account, essential-cookies notice, KVKK/GDPR policy. |
| Assistant | Bounded tool router: recommends tools, drafts briefs, finds/summarises *your own* saved content. Read-only. |
| Credits | Server-authoritative monthly credits with reservation, refunds, idempotency and rate limits in Postgres. |
| Accounts | Email + password with a **6-digit email code** to confirm the address, Google sign-in, password reset by code or link, two-step verification by **authenticator app or email code** (with recovery codes), sign out everywhere. |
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

### Render (free plan)

The repository contains a `render.yaml` Blueprint: Render → **New → Blueprint** → this repo. The free
web service has no persistent disk, so use an external PostgreSQL (e.g. Neon free, **direct** connection)
as `DATABASE_URL`; uploaded images are then stored in the database (`UPLOAD_STORAGE` defaults to
`database` when `DATABASE_URL` is set). `APP_SECRET`/`CRON_SECRET` are generated by Render and
`NEXT_PUBLIC_SITE_URL` defaults to the `onrender.com` address. Step-by-step guide (Turkish):
`docs/RENDER.md`.

### Node hosting panel without SSH (cPanel / Plesk)

Everything is built on your computer and uploaded as one zip; nothing runs on the server but the app.

```bash
npm run deploy:init      # creates .env.production (fresh APP_SECRET/CRON_SECRET, copies your integrations)
# edit NEXT_PUBLIC_SITE_URL (https domain) and DATA_DIR (/home/<user>/cab-data, outside public_html)
npm run deploy:package   # preflight → standalone build → Linux binaries → smoke test → deploy/cab-ai-<time>.zip
```

Upload, extract into a folder outside `public_html`, create a Node.js app with startup file
`app.js`, and follow `scripts/deploy/KURULUM.md` (also inside the zip, in Turkish). Shell-free
operations: migrations run on boot; `INITIAL_ADMIN_EMAIL` makes the first admin; cron calls
`POST /api/cron/backup` (online backup, keeps `BACKUP_KEEP`) and `/api/cron/digest`;
`RESTORE_BACKUP=<folder>` restores on the next start. A lock file keeps the embedded database
to a single process.

### Google sign-in

Google Cloud Console → APIs & Services → Credentials → *OAuth client ID* (Web application).
Authorised redirect URI: `{NEXT_PUBLIC_SITE_URL}/api/auth/google/callback`. Set `GOOGLE_CLIENT_ID`
and `GOOGLE_CLIENT_SECRET`; the button appears automatically. Only Google accounts with a verified
email can sign in; an existing account with the same email is linked.

### Gemini

Create an API key in Google AI Studio and set `GEMINI_API_KEY`. Requests go to the low-cost
`gemini-3.5-flash-lite` first (minimal thinking) and fall back automatically to `gemini-3.1-flash-lite`,
`gemini-3.5-flash` and `gemini-flash-latest` when a model is overloaded (503), out of quota (429), retired (404), too slow or
returns unusable JSON. A model that failed is skipped for a while (for quota errors, as long as Google
asks), so one exhausted model doesn't slow every request. Override with `GEMINI_MODEL` /
`GEMINI_FALLBACK_MODELS`.

> **Free tier limits are small and per model** — e.g. ~20 requests/day per model. Gemini 2.5 models
> are closed to new accounts (404), so don't set them.
> The chain adds the models' allowances together; for real traffic enable billing on the Google AI
> project. Current usage: <https://ai.dev/rate-limit>.

### Environment variables

| Variable | Where | Required for |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | public | Email links, OAuth redirect, secure cookies |
| `APP_SECRET` | **server only** | Production (2FA encryption, signed OAuth state) |
| `DATABASE_URL`, `DATABASE_SSL` | **server only** | External PostgreSQL (else embedded) |
| `DB_AUTO_MIGRATE`, `DATA_DIR` | server | Optional |
| `SMTP_URL`, `MAIL_FROM` | **server only** | Email delivery (else console in dev) |
| `MAIL_OUTBOX_DIR` | server (dev/test) | Without SMTP, also write emails as JSON files here (the E2E suite reads codes from it) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | **server only** | Google sign-in |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY` | public + **server only** | CAPTCHA on auth and contact forms |
| `GEMINI_API_KEY` | **server only** | All AI features |
| `GEMINI_MODEL`, `GEMINI_FALLBACK_MODELS`, `AI_TIMEOUT_MS`, `FORCE_HTTPS` | server | Optional tuning |
| `CRON_SECRET` | **server only** | Weekly digest endpoint (`Authorization: Bearer …`); unset = disabled |

Never prefix a secret with `NEXT_PUBLIC_`. `.env*` files and `.data/` are git-ignored (except `.env.example`).

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run db:migrate` | Apply pending migrations (external or embedded database) |
| `npm run admin:grant -- <email>` | Grant the admin role to a registered account (audited) |
| `npm run db:backup` | Back up the embedded database + uploads to `DATA_DIR/backups/<time>/` (stop the app first; with `DATABASE_URL` use `pg_dump`) |
| `npm run db:restore -- <folder>` | Restore a backup; the current data is moved to `DATA_DIR/pre-restore-<time>/`, never deleted |
| `npm run lint` | ESLint |
| `npm run typecheck` | Route type generation + `tsc --noEmit` |
| `npm test` | Vitest: unit, component and **database tests** (real migrations + RLS on PGlite) |
| `npm run test:e2e` | Playwright: builds, starts the app on a fresh embedded DB seeded with test accounts, then tests every page and flow (incl. 2FA, admin, isolation, live AI when a key is set). First run: `npx playwright install chromium` |
| `npm run test:live` | Live AI tests against Gemini with the real prompts and schemas (uses quota) |
| `npm run check` | lint + typecheck + tests |

The E2E server never sends email (SMTP is disabled for it) and uses its own APP_SECRET and database
in `.data/e2e`; test accounts are defined in `tests/e2e/support/users.mjs`.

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
- **"The AI provider is busy" / no answer** — every model in the chain was overloaded or out of quota.
  Check <https://ai.dev/rate-limit>; free-tier daily quotas reset at midnight Pacific time.
- **Google button missing** — both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` must be set; restart after editing env.
- **Migration checksum mismatch** — an applied migration file was edited. Restore it and add a new migration instead.
- **Start over locally** — stop the app and delete `.data/`.
- **Windows path with non-ASCII characters** — supported; builds and tests run from such paths.

## Documentation

`docs/ARCHITECTURE.md` · `docs/DATABASE_SCHEMA.md` · `docs/SECURITY.md` · `docs/IMPLEMENTATION_STATUS.md` · `docs/PROJECT_PLAN.md`
