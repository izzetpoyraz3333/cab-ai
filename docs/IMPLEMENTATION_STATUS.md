# Implementation status — 2026-10-28

Legend: ✅ implemented and verified locally · 🟡 implemented, needs external services to verify end to end · ⛔ not implemented

| Area | Status | Notes |
| --- | --- | --- |
| Marketing site (/, features, pricing, about, contact, privacy, terms, 404, 403) | ✅ | E2E: loads, 404, mobile nav, no horizontal overflow |
| Design system & primitives | ✅ | Tokens in `globals.css`; dark only |
| Self-hosted database (PostgreSQL or embedded PGlite) + migrator | ✅ | Real migrations in every DB test and in E2E (fresh embedded DB per run); `db:migrate` smoke-tested |
| Email + password auth (register, verify, login, logout, forgot/reset, change, sign out everywhere) | ✅ | Registration and unverified/incorrect sign-in verified by E2E against the real embedded DB |
| Google sign-in (OAuth + PKCE) | ✅ / 🟡 | With real keys, E2E verifies the full request to accounts.google.com (PKCE S256, state, nonce, httpOnly state cookie) and rejects forged callbacks; completing a sign-in needs a real Google account in a browser |
| Two-factor auth (TOTP + recovery codes), DB-level enforcement | ✅ | RFC 6238 vectors, replay guard, encryption, restrictive RLS; E2E: enrol, recovery codes, wrong/replayed code, recovery code once, turn off |
| Rate limits, Turnstile, CSRF, security headers | ✅ / 🟡 | Rate limiter and headers tested; Turnstile needs keys |
| Transactional email | 🟡 | Console output in dev verified; SMTP needs a server |
| Route protection (proxy + DAL) | ✅ | Anonymous redirects verified |
| Database schema, RLS, triggers | ✅ | PGlite tests on the real migrations |
| Credit accounting (reserve/complete/fail, idempotency, quotas, rate limits) | ✅ | PGlite + orchestrator unit tests |
| AI provider layer (Gemini) with model fallback chain, quota cooldown, output repair | ✅ | Unit-tested with a fake SDK; `npm run test:live` runs the real prompts/schemas against Gemini |
| Campaign Studio, Visual Lab prompt builder, Assistant | ✅ | Live end to end through the UI (E2E `ai.spec.ts`): generate → saved → credits → history → favorite → export |
| 3D Lab (text → primitive scene, live WebGL viewer, .glb export, mesh prompt) | ✅ | Live Gemini test; E2E renders a scene in the showcase and checks the .glb header |
| 3D mesh generation (sculpted meshes) | ⛔ | Needs a paid text-to-3D provider; UI says so and offers a mesh prompt instead |
| Community: profiles, shared prompts (most liked / trending / newest), likes, comments, saves, follows, notifications, showcase, reports | ✅ | 18 PGlite RLS/trigger tests; two-account E2E flow (`community.spec.ts`) |
| Moderation queue (hide/restore, suspend, audited) | ✅ | E2E `admin.spec.ts` |
| Image generation | ⛔ | No provider chosen; UI states this clearly |
| Brands, projects (archive/restore), library, favorites, history, campaigns | ✅ | SQL + RLS tested; full UI flows and cross-account isolation in E2E |
| Prompt library + safe substitution | ✅ | Component test for the runner |
| Usage page, billing (demo state) | ✅ | Billing intentionally has no payment provider |
| Admin (overview, users, sessions, security, usage, projects, providers, plans, system/audit) | ✅ | Mandatory 2FA, every admin page, plan change + audit log in E2E; last-admin/audit triggers DB-tested |
| Stripe / subscriptions | ⛔ | Requires provider choice and approval |
| Profile photos and brand logos (local disk storage, re-encoded) | ✅ | Unit (sharp, EXIF stripping, rejects SVG/HTML), DB grants, E2E upload/serve/privacy |
| Privacy: data export, account deletion, cookie notice, KVKK policy | ✅ | DB cascade tests; E2E `privacy.spec.ts` |
| Collections, remix chain, badges, sitemap/robots, share images | ✅ | DB RLS tests; unit badges; E2E `discovery.spec.ts` (incl. PNG share image) |
| Brand voice check, campaign localisation (AI) | ✅ | Unit phrase scan; live Gemini tests; E2E `tools.spec.ts` |
| Content calendar | ✅ | DB RLS tests; unit month grid; E2E `tools.spec.ts` |
| Ad previews, presentation links (PDF via print), brand import from a website | ✅ | DB RLS tests; SSRF unit tests; E2E `showcase.spec.ts` |
| Challenges (countdown, leaderboard, winner badge, admin create/delete) | ✅ | DB trigger/RLS tests; E2E `showcase.spec.ts`, `admin.spec.ts` |
| Home-page live demo, live 3D showcase | ✅ | E2E with a mocked provider answer (no quota used); API origin/validation checks |
| USDZ export, AR (Quick Look / WebXR), dictation, installable app | ✅ / 🟡 | USDZ file and manifest verified in E2E; AR and dictation are feature-detected and need a real phone / supported browser to try |
| Engineering page, status page, health check | ✅ | E2E `engagement.spec.ts` |
| Setup checklist, brief templates, version compare, keyboard shortcuts, live notification badge | ✅ | Unit (diff, shortcuts); E2E `engagement.spec.ts` |
| Pinned posts, remix tree, weekly digest (opt-in, cron) | ✅ / 🟡 | DB tests; E2E. Digest delivery needs `SMTP_URL` and a scheduler calling the cron endpoint |
| Accessibility (WCAG 2.1 AA, automated) | ✅ | axe-core on 18 public and signed-in pages (`a11y.spec.ts`) |
| Email codes: sign-up confirmation, password reset, two-step sign-in by email | ✅ / 🟡 | DB tests (`email-codes.test.ts`); E2E `email-codes.spec.ts` reads codes from the mail outbox; real delivery needs `SMTP_URL` |
| Post designer, client feedback & approval, headline polls, brand guides | ✅ | DB tests (`studio-tools.test.ts`); unit (colour, layout); E2E `studio-tools.spec.ts` (PNG size checked) |
| Campaign board, .ics export, palette & contrast tool, personal stats, search & tags, offline | ✅ | Unit (`ics`, colour); E2E `studio-tools.spec.ts`, axe audit of the new pages |
| cPanel/Plesk deployment without SSH (standalone bundle, Linux binaries, online backup/restore, first admin by env, single-process lock) | ✅ / 🟡 | `npm run deploy:package` smoke-tests the bundle (health, home page, backup, restore); DB tests for the lock and first admin. Needs a real panel to confirm the Passenger settings |
| Render deployment (Blueprint, external PostgreSQL, images in the database, site URL from Render) | ✅ / 🟡 | `tests/db/media-store.test.ts`; needs a real Render + Neon account to confirm the first boot |
| Real image generation (Visual Lab) | ⛔ | Gemini image models have no free-tier quota on this key (429 `limit: 0`); needs billing — waiting for the owner's decision |
| English / Turkish interface | ✅ | Every page, form, validation message, toast, API error, email and admin screen |
| Authenticated E2E suite | ✅ | Runs on a fresh seeded embedded database every time (no external accounts needed) |

## Checks run on 2026-10-31

- `npm run lint` — pass
- `npm run typecheck` — pass
- `npm test` — 340/340 (unit, component, i18n, PGlite database incl. community, collections, calendar, challenges, share links, account deletion, uploads, new-device alerts, backup/restore, SSRF guard)
- `npm run test:live` — 9/9 against the real Gemini API (campaign, image prompt, assistant, 3D scene, brand check, localisation)
- `npx playwright test` — 187/187 (incl. axe-core accessibility audit) (includes the production build)
- Load probe (embedded DB, production build): 12 concurrent signed-in page loads, p95 718 ms, no errors
- `npm audit --omit=dev` — 0 vulnerabilities. Dev-only: a moderate advisory in ESLint's `minimatch` (GHSA-g3hv-75wg-m249); the only offered fix downgrades ESLint to 4.x, so it waits for an upstream ESLint release. Linting only processes our own config.

## Next steps

1. Set `APP_SECRET`, `NEXT_PUBLIC_SITE_URL`, `SMTP_URL`, and (for multi-instance) `DATABASE_URL`.
2. Register, then `npm run admin:grant -- you@example.com`; enrol 2FA on first `/admin` visit.
3. Add `GEMINI_API_KEY` and run the manual smoke test in the README.
4. Optional: Google OAuth client, Turnstile keys.
5. Decide on billing (e.g. Stripe test mode) and an image provider.
