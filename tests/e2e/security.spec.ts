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

// Uses the server's real configuration: with Google keys the full OAuth request is checked
// (without following it to Google); without them the button is hidden and the route fails safely.
test("Google sign-in: correct OAuth request when configured, safe failure when not", async ({ page, request }) => {
  const res = await request.get("/api/auth/google/start?next=/dashboard/library", { maxRedirects: 0 });
  const location = res.headers()["location"] ?? "";
  const configured = location.startsWith("https://accounts.google.com/");

  for (const path of ["/login", "/register"]) {
    await page.goto(path);
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByRole("link", { name: "Continue with Google" })).toHaveCount(configured ? 1 : 0);
  }

  if (configured) {
    const url = new URL(location);
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("scope")).toBe("openid email profile");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toMatch(/^[\w-]{43}$/);
    expect(url.searchParams.get("state")).toMatch(/^[\w-]{20,}$/);
    expect(url.searchParams.get("nonce")).toMatch(/^[\w-]{20,}$/);
    expect(url.searchParams.get("client_id")).toMatch(/\.apps\.googleusercontent\.com$/);
    expect(url.searchParams.get("redirect_uri")).toMatch(/\/api\/auth\/google\/callback$/);
    // The state + PKCE verifier live in a short-lived, httpOnly cookie scoped to the callback.
    const cookie = res.headers()["set-cookie"] ?? "";
    expect(cookie).toMatch(/vyra_oauth=/);
    expect(cookie.toLowerCase()).toContain("httponly");
    expect(cookie).toContain("Path=/api/auth/google");
  } else {
    expect(location).toMatch(/\/login\?error=google_unavailable/);
    await page.goto("/api/auth/google/start?next=/dashboard");
    await expect(page.getByText("Google sign-in isn't available right now.")).toBeVisible();
  }
});

test("a Google callback with a valid-looking code but no matching state cookie is refused", async ({ request }) => {
  const res = await request.get("/api/auth/google/callback?code=4/abc&state=attacker-chosen", { maxRedirects: 0 });
  expect(res.headers()["location"]).toMatch(/\/login\?error=(oauth_failed|google_unavailable)/);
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
  await expect(page).toHaveURL(/\/verify-email\?email=/);
  await expect(page.getByText(/We sent a 6-digit code to/)).toBeVisible();

  // Signing in before confirming leads back to the code form (with a fresh code).
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("e2e-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/verify-email\?email=/);

  // A wrong password gets the generic message, not a hint that the account exists.
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("wrong-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Incorrect email or password.")).toBeVisible();
});
