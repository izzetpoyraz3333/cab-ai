import { expect, test } from "@playwright/test";
import { E2E_USERS, signIn } from "./support/helpers";

/* Password change, session revocation and sign-out — on a dedicated account. */

test.describe.configure({ mode: "serial" });

const user = E2E_USERS.pw;
const NEW_PASSWORD = "Pat-new-pass-2";

test("changing the password requires the current one and signs out other devices", async ({ browser }) => {
  const deviceA = await browser.newContext();
  const deviceB = await browser.newContext();
  const a = await deviceA.newPage();
  const b = await deviceB.newPage();
  await signIn(a, user);
  await signIn(b, user);

  await a.goto("/dashboard/settings/security");
  await a.getByLabel("Current password").fill("wrong-password-1");
  await a.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await a.getByLabel("Confirm new password", { exact: true }).fill(NEW_PASSWORD);
  await a.getByRole("button", { name: "Update password" }).click();
  await expect(a.getByText("Incorrect email or password.")).toBeVisible();

  await a.getByLabel("Current password").fill(user.password);
  await a.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await a.getByLabel("Confirm new password", { exact: true }).fill(NEW_PASSWORD);
  await a.getByRole("button", { name: "Update password" }).click();
  await expect(a.getByText(/password (was |has been )?updated/i)).toBeVisible();

  // This device stays signed in; the other one is signed out.
  await a.goto("/dashboard");
  await expect(a).toHaveURL(/\/dashboard/);
  await b.goto("/dashboard");
  await expect(b).toHaveURL(/\/login/);
  await deviceA.close();
  await deviceB.close();
});

test("the old password stops working, the new one works", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Incorrect email or password.")).toBeVisible();
  await signIn(page, { ...user, password: NEW_PASSWORD });
});

test("sign out of all devices ends every session", async ({ page }) => {
  await signIn(page, { ...user, password: NEW_PASSWORD });
  await page.goto("/dashboard/settings/security");
  await page.getByRole("button", { name: "Sign out of all devices" }).click();
  const confirm = page.getByRole("dialog").getByRole("button", { name: /Sign out/ });
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
});

test("forgot password answers the same for known and unknown emails", async ({ page }) => {
  for (const email of [user.email, "nobody-here@e2e.example.com"]) {
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: /Send|reset/i }).click();
    // Both land on the same code form; nothing reveals whether the account exists.
    await expect(page).toHaveURL(/\/reset-password\?email=/);
    await expect(page.getByText(/We sent a 6-digit code to/)).toBeVisible();
  }
});
