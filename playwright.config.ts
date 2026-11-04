import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3200);

/**
 * Runs against a production build on a fresh embedded database (.data/e2e) that
 * tests/e2e/support/seed.mjs fills with confirmed test accounts — no external database.
 *
 * Keys in .env.local are used as-is (Gemini → live AI tests, Google → OAuth redirect test),
 * except email: SMTP is disabled so test sign-ups never send real mail.
 * AI specs wait on the live provider and are slow; they assert either a real result or
 * the accurate "not configured" state.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  // Browsers, the server and the embedded database share one machine; more workers only
  // measure CPU contention (the server itself handles 12 concurrent page loads at p95 < 1 s).
  workers: 3,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    // Signed-out visitor with the cookie notice dismissed (written by auth.setup.ts).
    storageState: ".data/e2e-state/visitor.json",
  },
  projects: [
    // The setup project writes the saved states, so it starts from a clean browser.
    { name: "setup", testMatch: /auth\.setup\.ts/, use: { storageState: { cookies: [], origins: [] } } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /mobile\.spec\.ts|auth\.setup\.ts/, dependencies: ["setup"] },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/, dependencies: ["setup"] },
  ],
  webServer: {
    command: `node tests/e2e/support/seed.mjs && npm run build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    // Always a fresh server: the seed must run before it starts.
    reuseExistingServer: false,
    timeout: 300_000,
    stdout: "pipe",
    env: {
      DATA_DIR: ".data/e2e",
      // Test-only secret; production must set its own APP_SECRET.
      APP_SECRET: "e2e-only-secret-not-for-production-use-0123456789",
      SMTP_URL: "",
      // Emails are written here instead; tests read sign-in codes from it.
      MAIL_OUTBOX_DIR: ".data/e2e/outbox",
      // Test-only; enables POST /api/cron/digest for the digest test.
      CRON_SECRET: "e2e-cron-secret-not-for-production-0001",
    },
  },
});
