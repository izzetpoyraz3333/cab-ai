import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { E2E_USERS, SEED_ASSETS, expectPath, signIn, stateFile } from "./support/helpers";

/* KVKK/GDPR features: cookie notice, data export, account deletion. */

test.describe("cookie notice", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("shows once, explains essential cookies only, and stays dismissed", async ({ page }) => {
    await page.goto("/");
    const notice = page.getByRole("region", { name: "Cookie notice" });
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("essential cookies");
    await expect(notice.getByRole("link", { name: "Privacy policy" })).toHaveAttribute("href", /\/privacy$/);
    await notice.getByRole("button", { name: "OK" }).click();
    await expect(notice).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("region", { name: "Cookie notice" })).toHaveCount(0);
  });
});

test("the privacy policy describes KVKK rights and how to use them", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: /Your rights \(KVKK/ })).toBeVisible();
  await expect(page.getByText("Settings → Privacy → Download my data.")).toBeVisible();
  await expect(page.getByText(/\{email\}/)).toHaveCount(0);
});

test.describe("data export", () => {
  test.use({ storageState: stateFile("a") });

  test("downloads the user's own data and no secrets", async ({ page }) => {
    await page.goto("/dashboard/settings/privacy");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download my data" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^vyra-ai-data-\d{4}-\d{2}-\d{2}\.json$/);
    const text = readFileSync(await file.path(), "utf8");
    const data = JSON.parse(text);
    expect(data.format).toBe("vyra-ai-export/1");
    expect(data.account.user.email).toBe(E2E_USERS.a.email);
    expect(data.profile.display_name).toBe("Alice Tester");
    expect(data.library.map((x: { title: string }) => x.title)).toContain(SEED_ASSETS.scene);
    // Secrets never leave the server, and other people's private data isn't included.
    for (const secret of ["password_hash", "secret_ciphertext", "code_hash", "token_hash", "scrypt$"]) expect(text).not.toContain(secret);
    expect(text).not.toContain(E2E_USERS.b.email);
  });

  test("the export endpoint requires a session", async ({ browser }) => {
    const anon = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const res = await anon.request.get("/api/account/export");
    expect(res.status()).toBe(401);
    expect(res.headers()["cache-control"]).toContain("no-store");
    await anon.close();
  });
});

test.describe("account deletion", () => {
  test.describe.configure({ mode: "serial" });
  const user = E2E_USERS.del;

  test("needs the exact email and the current password", async ({ page }) => {
    await signIn(page, user);
    await page.goto("/dashboard/settings/privacy");
    await page.getByRole("button", { name: "Delete my account" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/Type your email/).fill("someone-else@example.com");
    await dialog.getByLabel("Current password").fill(user.password);
    await dialog.getByRole("button", { name: "Permanently delete my account" }).click();
    await expect(dialog.getByText("Type the email address of this account exactly.").first()).toBeVisible();

    await dialog.getByLabel(/Type your email/).fill(user.email);
    await dialog.getByLabel("Current password").fill("wrong-password-9");
    await dialog.getByRole("button", { name: "Permanently delete my account" }).click();
    await expect(dialog.getByText("Incorrect email or password.")).toBeVisible();
    // Still signed in, nothing deleted.
    await page.goto("/dashboard");
    await expectPath(page, /^\/dashboard/);
  });

  test("deletes the account permanently and signs out", async ({ page }) => {
    await signIn(page, user);
    await page.goto("/dashboard/settings/privacy");
    await page.getByRole("button", { name: "Delete my account" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/Type your email/).fill(user.email);
    await dialog.getByLabel("Current password").fill(user.password);
    await dialog.getByRole("button", { name: "Permanently delete my account" }).click();
    await expectPath(page, /^\/login$/);
    await expect(page.getByText("Your account and all of its data have been deleted.")).toBeVisible();

    await page.goto("/dashboard");
    await expectPath(page, /^\/login$/);
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Incorrect email or password.")).toBeVisible();
  });
});
