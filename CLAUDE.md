@AGENTS.md

# VYRA AI — project instructions

AI creative workspace SaaS. Next.js 16 (App Router, `cacheComponents` on), React 19,
TypeScript strict, Tailwind v4, self-hosted PostgreSQL (or embedded PGlite) with RLS, own Node.js auth,
Google Gemini. No third-party auth/database service.

## Commands

- `npm run dev` — dev server
- `npm run lint` / `npm run typecheck`
- `npm test` — Vitest (unit + PGlite database tests)
- `npm run test:e2e` — Playwright (builds, starts `next start` on a fresh embedded DB in `.data/e2e`)
- `npm run build`
- `npm run db:migrate` / `npm run admin:grant -- <email>` — stop the app first when using the embedded DB

## Conventions

- Read `node_modules/next/dist/docs/` before using a Next API you are unsure of. Next 16 renamed
  middleware to `src/proxy.ts`.
- With Cache Components, anything that reads cookies, headers, `searchParams`, or the database
  must render inside `<Suspense>`. Pages export a sync component that renders a static header
  and a suspended async body.
- Every data function in `src/lib/data/*` derives the user from the session (`requireUser()` /
  `requireAdmin()`); never accept a user id from the client.
- Server-only modules start with `import "server-only"`.
- Mutations live in `src/lib/actions/*` (Server Actions) or `src/app/api/*` (AI routes that need
  streaming-friendly JSON + idempotency). Do not duplicate a mutation in both.
- AI calls go through `src/lib/ai/provider.ts`; model ids only in `src/config/ai.ts` / env.
- Credits are accounted only through the `reserve_generation` / `complete_generation` /
  `fail_generation` SQL functions via `asService`. Costs live in the `ai_features` table.
- Database access only through `src/lib/db`: `asUser(ctx, fn)` for anything a user does (RLS applies),
  `asAnon` for anonymous writes, `asService` only after the caller is authorised (bypasses RLS).
  Parameterised SQL only. `auth.*` tables are never granted to request roles.
- Auth lives in `src/lib/auth/*` (sessions, accounts, google) and `src/lib/actions/{auth,mfa}.ts`.
  Admin actions call `requireAdmin({ fresh: true })` for critical changes and write the audit row in
  the same transaction.
- Schema changes = a new file in `database/migrations/` (never edit an applied one — checksums), then
  update `src/lib/db/types.ts`
  and `docs/DATABASE_SCHEMA.md`, and add a PGlite test in `tests/db/`.
- i18n: never hard-code UI text. Add the key to `src/i18n/dictionaries/en.ts` and `tr.ts`, then use
  `getT()` (server), `useI18n()` (client) or `getActionT()` (actions/routes). Zod messages are `v.*` keys.
  Pages live under `src/app/[locale]/`; links stay unprefixed (`/pricing`), the proxy adds the language.
- UI: tokens in `src/app/globals.css`; primitives in `src/components/ui`. Dark theme only.
- Never print `.env*` values. Never use `NEXT_PUBLIC_` for secrets.
