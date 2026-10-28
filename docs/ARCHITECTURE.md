# Architecture

## Layout

```
src/
  app/                 routes: (marketing), (auth), auth/callback, dashboard/*, admin/*, api/*
  components/          ui/ (primitives), layout/, marketing/, dashboard/, campaigns/, visual-lab/,
                       brand/, projects/, prompts/, assistant/, admin/, settings/
  config/              site, plans, navigation, ai (model ids), options (enums for forms + schemas)
  content/             marketing copy (kept out of components for future localisation)
  hooks/               use-generation (idempotent generation client)
  lib/
    ai/                provider abstraction, Gemini adapter, errors, prompts, assistant router
    auth/              session DAL (requireUser / requireAdmin), redirect safety
    actions/           Server Actions (all mutations except AI generation)
    data/              read-side Data Access Layer (workspace, usage, admin)
    usage/generation   reserve → generate → complete/fail orchestrator
    supabase/          server / browser / admin clients, Database types
    validation/        Zod schemas shared by forms, actions and routes
    env/               validated public and server env
  proxy.ts             session refresh + optimistic redirects (Next 16 "middleware")
supabase/migrations/   schema, accounting RPCs, RLS, seed templates
tests/                 unit/, db/ (PGlite), e2e/ (Playwright)
```

## Rendering model (Cache Components)

`cacheComponents` is on. Anything reading cookies, `searchParams`, `params` or the database renders
inside `<Suspense>`. Pages export a sync component with a static header and a suspended async body,
so the shell prerenders and personal data streams in. `getSessionUser()` always touches `cookies()`
first so auth state is never baked into a prerendered page. Client components that need the pathname
on dynamic routes isolate it behind their own `Suspense` (see `app-shell.tsx`).

## Request flow: generation

```
Client (useGeneration, Idempotency-Key) ──POST──▶ /api/generate/campaign
  getSessionUser()            verified JWT via supabase.auth.getClaims()
  Zod validate body           size-capped JSON
  load brand/project via RLS  not yours → 404
  runGeneration()
    getTextProvider()         fails before charging if AI not configured
    reserve_generation RPC    lock profile row, idempotency, quota, rate & concurrency limits
    prepare()                 create/update campaign row (user RLS client)
    provider.generateStructured()  JSON-schema mode, timeout, Zod validation, 1 retry on bad JSON
    complete_generation RPC   insert asset (ownership re-checked in SQL), mark job succeeded
    on error → fail_generation RPC with refund flag from the error code
  ◀── { ok, assetId, campaignId, content, units }
```

No DB transaction is held open during the provider call (reservation pattern).

## Mutations

Server Actions in `lib/actions/*` re-authenticate, validate with Zod and write through the user's
RLS client; the database enforces ownership even if an app check were missed. `refresh()` updates
the client router. AI generation uses Route Handlers because it needs idempotency headers, abort
on disconnect and typed JSON errors.

## AI provider layer

`TextProvider.generateStructured<T>({ system, prompt, schema })`. Adding a provider = one adapter
file + a branch in `getTextProvider()`. Feature code never names a model. Errors normalise to
`GenerationErrorCode` with HTTP status, user message and refund policy (`lib/ai/errors.ts`).

## Assistant

Two model calls per question: a router that picks one tool from a fixed enum, then an answer
written from the tool result. Tools are read-only queries through the user's RLS client. The model
names destinations from an enum; the server maps them to URLs. See `lib/ai/assistant.ts`.

## Admin

`requireAdmin()` (server-verified role in `user_roles`) is called inside every admin data function
and action *before* the service-role client is created. Admin views show metadata only.

## Internationalisation (English / Turkish)

- All pages live under `src/app/[locale]/` and are prerendered once per language (`generateStaticParams`).
- URLs carry no language prefix. `src/proxy.ts` picks the language — a `/tr/...` or `/en/...` prefix
  (sets the `vyra_locale` cookie, then redirects to the clean URL), else the cookie, else
  `Accept-Language` — and rewrites the request to `/{locale}/...` internally. API routes and
  `/auth/callback` are not rewritten.
- Strings live in `src/i18n/dictionaries/en.ts` (source of truth) and `tr.ts`, which must match its
  shape (`Dictionary` type + `tests/unit/i18n.test.ts` checks keys, placeholders and coverage).
- Server Components: `const { t, locale } = await getT()` (uses `next/root-params`).
  Client Components: `const { t, fmt, tv, locale } = useI18n()`.
  Server Actions / Route Handlers: `getActionT()` (reads the cookie).
- Zod schemas emit keys such as `"v.emailInvalid"` / `"v.max:120"`; `<Field>` translates them.
- API errors are codes; the client shows `t.errors[code]`.
- Option *values* (tones, styles, objectives) stay English because they are sent to the AI; only
  their labels are translated (`t.options.*`).
- Signed-in users' choice is also saved to `profiles.locale`; sign-up stores it via auth metadata.
- The assistant replies in the interface language; Campaign Studio defaults its output language to it.
- Not localised: Supabase Auth emails (configure templates in the Supabase dashboard) and plan/feature
  names stored in the database (the UI maps known ids to translated names).
