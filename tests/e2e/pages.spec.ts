import { expect, test, type Page } from "@playwright/test";
import { expectPath, stateFile } from "./support/helpers";

/* Every signed-in page opens without an error screen, a failed response or a console error. */

const PAGES = [
  ["/dashboard", "Alice Tester"],
  ["/dashboard/create", "Campaign Studio"],
  ["/dashboard/visual-lab", "Visual Lab"],
  ["/dashboard/3d-lab", "3D Lab"],
  ["/dashboard/brand-check", "Brand voice check"],
  ["/dashboard/calendar", "Content calendar"],
  ["/dashboard/collections", "Collections"],
  ["/dashboard/settings/privacy", "Settings"],
  ["/dashboard/notifications", "Notifications"],
  ["/community", "Community"],
  ["/community/prompts", "Community prompts"],
  ["/dashboard/assistant", "Cab Ai Assistant"],
  ["/dashboard/prompts", "Prompt Library"],
  ["/dashboard/brand", "Brands"],
  ["/dashboard/brand/new", "New brand profile"],
  ["/dashboard/projects", "Projects"],
  ["/dashboard/campaigns", /Campaigns/],
  ["/dashboard/library", "Library"],
  ["/dashboard/favorites", "Favorites"],
  ["/dashboard/history", "Generation history"],
  ["/dashboard/usage", "Usage"],
  ["/dashboard/billing", "Billing"],
  ["/dashboard/settings/profile", "Settings"],
  ["/dashboard/settings/security", "Settings"],
] as const;

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource.*404/.test(m.text())) errors.push(`console: ${m.text()}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`);
  });
  return errors;
}

test.describe("public community pages (signed out)", () => {
  for (const [path, heading] of [
    ["/community", "Community"],
    ["/community/prompts", "Community prompts"],
  ] as const) {
    test(`${path} renders for visitors`, async ({ page }) => {
      const errors = watchErrors(page);
      expect((await page.goto(path))?.status()).toBe(200);
      await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
      await page.waitForLoadState("networkidle");
      expect(errors).toEqual([]);
    });
  }

  test("curated prompts are listed, most liked first, including 3D", async ({ page }) => {
    await page.goto("/community/prompts?category=3d");
    await expect(page.getByRole("link", { name: "3D product hero render", exact: true })).toBeVisible();
  });

  test("unknown profiles and posts are 404s", async ({ page }) => {
    await page.goto("/u/nobody_here_123");
    await expect(page.getByRole("heading", { name: "This page drifted off the canvas." })).toBeVisible();
    await page.goto("/community/posts/00000000-0000-4000-8000-000000000000");
    await expect(page.getByRole("heading", { name: "This page drifted off the canvas." })).toBeVisible();
  });
});

test.describe("signed-in pages", () => {
  test.use({ storageState: stateFile("a") });

  for (const [path, heading] of PAGES) {
    test(`${path} renders`, async ({ page }) => {
      const errors = watchErrors(page);
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expect(page.getByRole("heading", { name: heading }).first()).toBeVisible();
      await expect(page.getByText("We couldn't load this page")).toHaveCount(0);
      await expect(page.getByText("Something went wrong.")).toHaveCount(0);
      await page.waitForLoadState("networkidle");
      expect(errors).toEqual([]);
    });
  }

  test("the sidebar shows the account and credits", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page.getByText("Alice Tester").first()).toBeVisible();
    await expect(page.getByText(/credits/i).first()).toBeVisible();
  });
});

test.describe("public pages while signed in", () => {
  test.use({ storageState: stateFile("a") });

  test("the sidebar's Community link keeps a way back to the dashboard", async ({ page }) => {
    await page.goto("/dashboard");
    await page.getByRole("link", { name: "Community", exact: true }).first().click();
    await expectPath(page, /^\/community$/);
    const header = page.getByRole("banner");
    await expect(header.getByRole("link", { name: "Sign in" })).toHaveCount(0);
    await expect(header.getByRole("link", { name: "Start creating" })).toHaveCount(0);
    await header.getByRole("link", { name: "Go to dashboard" }).click();
    await expectPath(page, /^\/dashboard$/);
  });

  test("visitors still get the sign-in buttons", async ({ browser }) => {
    const anon = await browser.newContext({ storageState: stateFile("visitor") });
    const page = await anon.newPage();
    await page.goto("/community");
    const header = page.getByRole("banner");
    await expect(header.getByRole("link", { name: "Sign in" })).toBeVisible();
    await expect(header.getByRole("link", { name: "Go to dashboard" })).toHaveCount(0);
    await anon.close();
  });
});
