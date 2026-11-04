import { expect, test } from "@playwright/test";
import { E2E_USERS, enrollTotp, nextTotp, signIn } from "./support/helpers";

/* Two-step verification end to end, acting as the authenticator app. */

test.describe.configure({ mode: "serial" });

const user = E2E_USERS.mfa;
const used = new Set<string>();
let secret = "";
let recoveryCodes: string[] = [];

test("turn on 2FA from security settings and get recovery codes", async ({ page }) => {
  await signIn(page, user);
  await page.goto("/dashboard/settings/security");
  await expect(page.getByText("Off — anyone with your password can sign in.")).toBeVisible();
  await page.getByRole("link", { name: "Turn on" }).click();
  await expect(page).toHaveURL(/\/mfa/);
  ({ secret, recoveryCodes } = await enrollTotp(page, used));
  await page.getByRole("button", { name: "I've saved them — continue" }).click();
  // Wait for the redirect: it carries the rotated session cookie.
  await page.waitForURL((url) => url.pathname === "/dashboard/settings/security");
  await page.reload();
  await expect(page.getByText("On — signing in requires a code", { exact: false })).toBeVisible();
});

test("password alone no longer opens the account", async ({ page }) => {
  await signIn(page, user, { expectUrl: /\/mfa/ });
  await expect(page.getByRole("heading", { name: "Confirm it's you" })).toBeVisible();
  // The dashboard stays closed until the second step.
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/mfa/);
});

test("a wrong code is rejected and a correct one signs in", async ({ page }) => {
  await signIn(page, user, { expectUrl: /\/mfa/ });
  await page.getByLabel("6-digit code").fill("000000");
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByText("That code is incorrect or has expired.", { exact: false })).toBeVisible();
  await page.getByLabel("6-digit code").fill(await nextTotp(secret, used));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
});

test("a code can't be used twice (replay protection)", async ({ page }) => {
  await signIn(page, user, { expectUrl: /\/mfa/ });
  const reused = [...used].at(-1)!;
  await page.getByLabel("6-digit code").fill(reused);
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByText("That code is incorrect or has expired.", { exact: false })).toBeVisible();
});

test("a recovery code works once", async ({ page, browser }) => {
  await signIn(page, user, { expectUrl: /\/mfa/ });
  await page.getByRole("button", { name: "Use a recovery code" }).click();
  await page.getByLabel("Recovery code").fill(recoveryCodes[0]);
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL(/\/dashboard/);

  const other = await browser.newContext();
  const page2 = await other.newPage();
  await signIn(page2, user, { expectUrl: /\/mfa/ });
  await page2.getByRole("button", { name: "Use a recovery code" }).click();
  await page2.getByLabel("Recovery code").fill(recoveryCodes[0]);
  await page2.getByRole("button", { name: "Verify" }).click();
  await expect(page2.getByText("That code is incorrect or has expired.", { exact: false })).toBeVisible();
  await other.close();
});

test("2FA can be turned off again from an aal2 session", async ({ page }) => {
  await signIn(page, user, { expectUrl: /\/mfa/ });
  await page.getByLabel("6-digit code").fill(await nextTotp(secret, used));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto("/dashboard/settings/security");
  await page.getByRole("button", { name: "Turn off" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByText("Two-step verification turned off")).toBeVisible();
  await expect(page.getByText("Off — anyone with your password can sign in.")).toBeVisible();
  // And the next sign-in needs only the password again.
  await page.context().clearCookies();
  await signIn(page, user);
});
