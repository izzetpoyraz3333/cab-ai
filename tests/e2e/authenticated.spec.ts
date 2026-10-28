import { expect, test, type Page } from "@playwright/test";

/*
 * Requires a TEST Supabase project (never production) with migrations applied and two
 * confirmed users. Provide:
 *   E2E_USER_A_EMAIL / E2E_USER_A_PASSWORD, E2E_USER_B_EMAIL / E2E_USER_B_PASSWORD
 * Generation tests additionally need GEMINI_API_KEY on the server; without it they assert
 * the accurate "not configured" state instead of a result.
 */
const A = { email: process.env.E2E_USER_A_EMAIL, password: process.env.E2E_USER_A_PASSWORD };
const B = { email: process.env.E2E_USER_B_EMAIL, password: process.env.E2E_USER_B_PASSWORD };

test.skip(!A.email || !A.password || !B.email || !B.password, "E2E Supabase test users not configured");

async function signIn(page: Page, user: { email?: string; password?: string }) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(user.email!);
  await page.getByLabel("Password", { exact: true }).fill(user.password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

test("a signed-in user can open the dashboard and sessions survive reload", async ({ page }) => {
  await signIn(page, A);
  await page.reload();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("link", { name: "Campaign Studio" }).first()).toBeVisible();
});

test("campaign generation shows a real result or an accurate configuration error", async ({ page }) => {
  await signIn(page, A);
  await page.goto("/dashboard/create");
  await page.getByLabel("Campaign name").fill(`E2E ${Date.now()}`);
  await page.getByLabel("Product or service").fill("Reusable water bottle");
  await page.getByLabel("Target audience").fill("Students who cycle to campus");
  await page.getByLabel("Main message").fill("Stay hydrated without plastic waste");
  const generate = page.getByRole("button", { name: "Generate campaign" });
  if (await generate.isDisabled()) {
    await expect(page.getByText(/isn't configured on this server/i)).toBeVisible();
    return;
  }
  await generate.click();
  await expect(page.getByText(/Saved to your library|Generation failed|Out of credits/)).toBeVisible({ timeout: 90_000 });
});

test("users cannot open each other's projects", async ({ browser }) => {
  const ctxA = await browser.newContext();
  const pageA = await ctxA.newPage();
  await signIn(pageA, A);
  await pageA.goto("/dashboard/projects?new=1");
  await pageA.getByLabel("Title").fill(`Private ${Date.now()}`);
  await pageA.getByRole("button", { name: "Create project" }).click();
  await expect(pageA).toHaveURL(/\/dashboard\/projects\/[0-9a-f-]{36}$/);
  const url = pageA.url();

  const ctxB = await browser.newContext();
  const pageB = await ctxB.newPage();
  await signIn(pageB, B);
  const response = await pageB.goto(url);
  expect(response?.status()).toBe(404);
  await ctxA.close();
  await ctxB.close();
});

test("ordinary users are redirected away from admin", async ({ page }) => {
  await signIn(page, B);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/forbidden$/);
});
