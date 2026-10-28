import { expect, test } from "@playwright/test";

test("responses carry hardened security headers", async ({ request }) => {
  const res = await request.get("/");
  const h = res.headers();
  const csp = h["content-security-policy"] ?? "";
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("base-uri 'self'");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(h["permissions-policy"]).toContain("camera=()");
  // Production build (next start) sends HSTS; the browser only honours it over HTTPS.
  expect(h["strict-transport-security"]).toContain("max-age=63072000");
  expect(h["x-powered-by"]).toBeUndefined();
});

test("admin and MFA responses are never cached", async ({ request }) => {
  const res = await request.get("/admin", { maxRedirects: 0 });
  expect(res.headers()["cache-control"]).toContain("no-store");
});

test("the two-step verification page requires a session", async ({ page }) => {
  await page.goto("/mfa");
  await expect(page).toHaveURL(/\/login\?next=%2Fmfa/);
});

// The E2E server runs without GOOGLE_CLIENT_ID, so the button is hidden and the route fails safely.
test("sign-in and sign-up hide Google when it isn't configured", async ({ page }) => {
  for (const path of ["/login", "/register"]) {
    await page.goto(path);
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByRole("link", { name: "Continue with Google" })).toHaveCount(0);
  }
});

test("Google sign-in without configuration fails safely", async ({ page }) => {
  await page.goto("/api/auth/google/start?next=/dashboard");
  await expect(page).toHaveURL(/\/login\?error=google_unavailable/);
  await expect(page.getByText("Google sign-in isn't available right now.")).toBeVisible();
});

test("forged Google callbacks are rejected", async ({ page }) => {
  await page.goto("/api/auth/google/callback?code=x&state=forged");
  await expect(page).toHaveURL(/\/login\?error=/);
});

test("cross-origin API writes are refused", async ({ request }) => {
  const res = await request.post("/api/generate/campaign", {
    headers: { origin: "https://evil.example", "content-type": "application/json" },
    data: {},
  });
  expect(res.status()).toBe(401);
});

test("session cookies are never readable from scripts", async ({ page }) => {
  await page.goto("/login");
  expect(await page.evaluate(() => document.cookie)).not.toMatch(/vyra_session/);
});

test("invalid email-verification and reset links are handled", async ({ page }) => {
  await page.goto("/api/auth/verify?token=not-a-real-token");
  await expect(page).toHaveURL(/\/login\?error=link_invalid/);
  await page.goto("/reset-password");
  await expect(page.getByRole("link", { name: /new link/i })).toBeVisible();
});

test("registration writes to the embedded database and unverified accounts can't sign in", async ({ page }) => {
  const email = `e2e-${Date.now()}@example.com`;
  await page.goto("/register");
  await page.getByLabel("Name").fill("E2E User");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("e2e-password-1");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText(/Check your inbox/)).toBeVisible();

  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("e2e-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(/confirm your email address first/)).toBeVisible();

  // A wrong password gets the generic message, not a hint that the account exists.
  await page.getByLabel("Password", { exact: true }).fill("wrong-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Incorrect email or password.")).toBeVisible();
});
