import { test as setup, type Page } from "@playwright/test";
import { E2E_USERS, signIn, stateFile } from "./support/helpers";

/*
 * Saved browser states reused by the specs:
 *   - visitor: signed out, cookie notice already dismissed (so the fixed notice never covers
 *     buttons other tests click). privacy.spec.ts tests the notice itself in a clean browser.
 *   - a, b: everyday accounts signed in once (keeps login rate limits untouched).
 */
async function dismissCookieNotice(page: Page) {
  await page.goto("/");
  await page.evaluate(() => window.localStorage.setItem("vyra-cookie-notice", "1"));
}

setup("visitor", async ({ page }) => {
  await dismissCookieNotice(page);
  // Keep only the localStorage flag: a saved language cookie would override Accept-Language
  // in the i18n specs.
  await page.context().clearCookies();
  await page.context().storageState({ path: stateFile("visitor") });
});

for (const key of ["a", "b"] as const) {
  setup(`sign in ${key}`, async ({ page }) => {
    await dismissCookieNotice(page);
    await signIn(page, E2E_USERS[key]);
    await page.context().storageState({ path: stateFile(key) });
  });
}
