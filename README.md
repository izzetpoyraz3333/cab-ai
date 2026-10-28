# VYRA AI

An AI creative workspace: define a brand once, generate on-brand marketing campaigns and
art-directed image prompts, and keep every result organised in projects and a searchable library.

**Stack:** Next.js 16 (App Router, Cache Components) · React 19 · TypeScript (strict) · Tailwind CSS v4 ·
Radix primitives · Supabase (Auth, Postgres, RLS) · Google Gemini · Zod · Vitest · PGlite · Playwright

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
| Admin | Live metrics, users (plan change, suspension), plans & feature costs, provider health, audit log. |
| Billing | Demo state only. No payment provider is connected and no card data is collected. |
| Languages | Full interface in **English and Turkish** (switcher in header, sidebar and settings; auto-detected from the browser; `/tr` and `/en` links). Curated prompt templates in both languages. |

## Getting started

```bash
npm install
cp .env.example .env.local      # then fill in values (see below)
npm run dev                     # http://localhost:3000
```

The marketing site works with no configuration. Auth, the dashboard and AI need the steps below.

### 1. Supabase

1. Create a project at <https://supabase.com> (free tier is fine).
2. **Apply the migrations** in `supabase/migrations/` in filename order — either:
   - paste each file into the SQL editor and run it, or
   - with the CLI: `npx supabase link --project-ref <ref>` then `npx supabase db push`.
3. Project Settings → API: copy the URL, the **publishable/anon** key and the **service role/secret** key into `.env.local`.
4. Authentication → URL configuration: set Site URL to your `NEXT_PUBLIC_SITE_URL` and add
   `http://localhost:3000/auth/callback` (and your production URL) to Redirect URLs.
5. Make yourself an admin (SQL editor, after signing up):
   ```sql
   insert into public.user_roles (user_id, role)
   select id, 'admin' from auth.users where email = 'you@example.com';
   ```

### 2. Gemini

Create an API key in Google AI Studio and set `GEMINI_API_KEY`. `GEMINI_MODEL` defaults to
`gemini-flash-latest`; pin a specific model for reproducible output.

### Environment variables

| Variable | Where | Required for |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | public | Auth email links |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Auth, data |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | public | Auth, data (RLS protects data) |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | Credit accounting, admin panel |
| `GEMINI_API_KEY` | **server only** | All AI features |
| `GEMINI_MODEL`, `AI_TIMEOUT_MS` | server | Optional tuning |

Never prefix a secret with `NEXT_PUBLIC_`. `.env*` files are git-ignored (except `.env.example`).

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` | ESLint |
| `npm run typecheck` | Route type generation + `tsc --noEmit` |
| `npm test` | Vitest: unit, component and **database tests** (migrations + RLS on PGlite, no Docker) |
| `npm run test:e2e` | Playwright (builds and starts the app). First run: `npx playwright install chromium` |
| `npm run check` | lint + typecheck + tests |

Authenticated E2E specs run only when `E2E_USER_A_EMAIL/PASSWORD` and `E2E_USER_B_EMAIL/PASSWORD`
point to confirmed users in a **test** Supabase project.

### Manual smoke test with a real provider

1. Configure Supabase + Gemini in `.env.local`, `npm run dev`.
2. Register, confirm email, sign in.
3. Create a brand, then generate a campaign that uses it — check the forbidden phrases are absent.
4. Visit History: the job shows **Succeeded** and the credit cost; Usage shows the debit.
5. Temporarily set an invalid `GEMINI_API_KEY`, generate again: you should see a clear error and History
   should show the job as failed with 0 credits (refunded).

## Image generation

Not connected. To add it: choose a provider, add an adapter beside `src/lib/ai/providers/gemini.ts`,
a Supabase Storage bucket with per-user path policies, an `ai_features` row for its cost, and flip
`isImageAIConfigured()` in `src/lib/ai/provider.ts`.

## Troubleshooting

- **“Authentication isn't configured”** — public Supabase env vars missing; restart the dev server after editing `.env.local`.
- **“Usage tracking isn't configured”** on generate — `SUPABASE_SERVICE_ROLE_KEY` missing.
- **Email links say “invalid or expired”** — add `/auth/callback` to Supabase Redirect URLs; open the link in the same browser you signed up in (PKCE), or switch the email templates to the `token_hash` flow.
- **Windows path with non-ASCII characters** — supported; builds and tests run from such paths.

## Documentation

`docs/ARCHITECTURE.md` · `docs/DATABASE_SCHEMA.md` · `docs/SECURITY.md` · `docs/IMPLEMENTATION_STATUS.md` · `docs/PROJECT_PLAN.md`
