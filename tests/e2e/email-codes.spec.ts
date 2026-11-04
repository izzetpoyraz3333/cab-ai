import { expect, test, type Page } from "@playwright/test";
import { expectPath } from "./support/helpers";
import { readCode } from "./support/mail";

/*
 * Six-digit email codes end to end: confirming a new account, two-step sign-in by email, and
 * resetting a password. Each test registers its own account; codes are read from the E2E
 * server's mail outbox.
 */

// Each test is a different visitor: its own IP (the app trusts the proxy's X-Forwarded-For),
// so these sign-ins don't share the per-IP login budget with the rest of the suite.
test.use({ storageState: { cookies: [], origins: [] } });
test.beforeEach(async ({ context }, info) => {
  await context.setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.${10 + info.workerIndex * 10 + info.retry}` });
});

const PASSWORD = "Code-e2e-pass-1";

async function register(page: Page, email: string) {
  await page.goto("/register");
  await page.getByLabel("Name").fill("Code Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  const since = Date.now();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/verify-email\?email=/);
  return since;
}

async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

const unique = (tag: string) => `${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@e2e.example.com`;

test("sign-up: the emailed code confirms the address and signs the account in", async ({ page }) => {
  const email = unique("verify");
  const since = await register(page, email);
  const code = await readCode(email, since);

  // A wrong code is refused with a clear message.
  await page.getByLabel("6-digit code").fill(code === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Confirm and sign in" }).click();
  await expect(page.getByText("That code is wrong or has expired.", { exact: false })).toBeVisible();

  await page.getByLabel("6-digit code").fill(code);
  await page.getByRole("button", { name: "Confirm and sign in" }).click();
  await expectPath(page, /^\/dashboard$/);
  // The code is single-use.
  await page.context().clearCookies();
  await page.goto(`/verify-email?email=${encodeURIComponent(email)}`);
  await page.getByLabel("6-digit code").fill(code);
  await page.getByRole("button", { name: "Confirm and sign in" }).click();
  await expect(page.getByText("That code is wrong or has expired.", { exact: false })).toBeVisible();
});

test("two-step sign-in by email: enable it in settings, then every sign-in asks for a code", async ({ page }) => {
  const email = unique("mfa-email");
  const since = await register(page, email);
  await page.getByLabel("6-digit code").fill(await readCode(email, since));
  await page.getByRole("button", { name: "Confirm and sign in" }).click();
  await expectPath(page, /^\/dashboard$/);

  // Turn on email codes as the second step.
  await page.goto("/dashboard/settings/security");
  await page.getByRole("link", { name: "Turn on", exact: true }).click();
  await expectPath(page, /^\/mfa$/);
  const enrolStart = Date.now();
  await page.getByRole("button", { name: /Email code/ }).click();
  await expect(page.getByText(/We sent a 6-digit code to/)).toBeVisible();
  await page.getByLabel("6-digit code").fill(await readCode(email, enrolStart));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByRole("list", { name: /recovery codes/i })).toBeVisible();
  await page.getByRole("button", { name: "I've saved them — continue" }).click();
  await expectPath(page, /^\/dashboard\/settings\/security$/);
  await expect(page.getByText("Method: 6-digit code by email")).toBeVisible();

  // Sign out and back in: the password alone isn't enough.
  await page.context().clearCookies();
  const loginStart = Date.now();
  await signIn(page, email);
  await expectPath(page, /^\/mfa$/);
  await expect(page.getByText(/We sent a 6-digit code to/)).toBeVisible();
  // Protected pages keep sending the session back here; each visit emails a fresh code.
  const retryStart = Date.now();
  await page.goto("/dashboard");
  await expectPath(page, /^\/mfa$/);
  await expect(page.getByText(/We sent a 6-digit code to/)).toBeVisible();
  await page.getByLabel("6-digit code").fill(await readCode(email, Math.max(loginStart, retryStart)));
  await page.getByRole("button", { name: "Verify" }).click();
  await expectPath(page, /^\/dashboard$/);
});

test("password reset with the emailed code ends old sessions and the new password works", async ({ page, browser }) => {
  const email = unique("reset");
  const since = await register(page, email);
  await page.getByLabel("6-digit code").fill(await readCode(email, since));
  await page.getByRole("button", { name: "Confirm and sign in" }).click();
  await expectPath(page, /^\/dashboard$/);

  const other = await browser.newContext({ storageState: { cookies: [], origins: [] }, extraHTTPHeaders: { "x-forwarded-for": "198.51.100.250" } });
  const otherPage = await other.newPage();
  await otherPage.goto("/forgot-password");
  await otherPage.getByLabel("Email").fill(email);
  const resetStart = Date.now();
  await otherPage.getByRole("button", { name: /Send|reset/i }).click();
  await expect(otherPage).toHaveURL(/\/reset-password\?email=/);
  await otherPage.getByLabel("6-digit code").fill(await readCode(email, resetStart));
  await otherPage.getByLabel("New password", { exact: true }).fill("Brand-new-pass-2");
  await otherPage.getByLabel("Confirm new password").fill("Brand-new-pass-2");
  await otherPage.getByRole("button", { name: "Update password" }).click();
  await expect(otherPage.getByText(/Password updated|updated/i).first()).toBeVisible();
  await other.close();

  // The first browser's session was ended by the reset.
  await page.goto("/dashboard");
  await expectPath(page, /^\/login$/);
  await signIn(page, email, PASSWORD);
  await expect(page.getByText("Incorrect email or password.")).toBeVisible();
  await signIn(page, email, "Brand-new-pass-2");
  await expectPath(page, /^\/dashboard$/);
});
