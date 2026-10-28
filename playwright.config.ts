import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3200);

/**
 * Runs against a production build. Public-flow specs need no external services.
 * Authenticated specs (tests/e2e/authenticated.spec.ts) run only when E2E_* credentials
 * for test accounts are provided — see README. The server uses its own embedded database
 * under .data/e2e, so no external service is needed.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /mobile\.spec\.ts/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: {
    // Fresh embedded database per run, so rate limits and accounts never leak between runs.
    command: `node -e "require('fs').rmSync('.data/e2e',{recursive:true,force:true})" && npm run build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    env: {
      DATA_DIR: ".data/e2e",
      // Test-only secret; production must set its own APP_SECRET.
      APP_SECRET: process.env.APP_SECRET ?? "e2e-only-secret-not-for-production-use-0123456789",
    },
  },
});
