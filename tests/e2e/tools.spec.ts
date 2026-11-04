import { expect, test } from "@playwright/test";
import { AI_TIMEOUT, SEED_ASSETS, stateFile } from "./support/helpers";

/* Content calendar (no AI), brand voice check and campaign localisation (live AI). */

test.describe.configure({ mode: "serial" });
test.use({ storageState: stateFile("a") });

const TITLE = `Autumn launch post ${Date.now()}`;

test("calendar: add an entry linked to a library item, edit its status, delete it", async ({ page, browser }) => {
  await page.goto("/dashboard/calendar?month=2026-11");
  await expect(page.getByRole("heading", { name: /November 2026/i })).toBeVisible();
  await page.getByRole("button", { name: "New entry" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill(TITLE);
  await dialog.getByLabel("Date").fill("2026-11-12");
  await dialog.getByLabel("Platform").selectOption("instagram");
  await dialog.getByLabel("Library item").selectOption({ label: SEED_ASSETS.scene });
  await dialog.getByRole("button", { name: "Save entry" }).click();
  await expect(page.getByText("Entry saved")).toBeVisible();
  const chip = page.getByRole("button", { name: TITLE });
  await expect(chip).toBeVisible();
  await expect(page.getByText("1 planned · 0 ready · 0 published")).toBeVisible();

  await chip.click();
  await page.getByRole("dialog").getByLabel("Status").selectOption("published");
  await page.getByRole("dialog").getByRole("button", { name: "Save entry" }).click();
  await expect(page.getByText("0 planned · 0 ready · 1 published")).toBeVisible();

  // Other months don't show it; other users never see it.
  await page.getByRole("link", { name: "Next month" }).click();
  await expect(page.getByRole("heading", { name: /December 2026/i })).toBeVisible();
  await expect(page.getByRole("button", { name: TITLE })).toHaveCount(0);
  const bob = await browser.newContext({ storageState: stateFile("b") });
  const bp = await bob.newPage();
  await bp.goto("/dashboard/calendar?month=2026-11");
  await expect(bp.getByRole("button", { name: TITLE })).toHaveCount(0);
  await bob.close();

  await page.goto("/dashboard/calendar?month=2026-11");
  await page.getByRole("button", { name: TITLE }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Entry deleted")).toBeVisible();
  await expect(page.getByRole("button", { name: TITLE })).toHaveCount(0);
});

test("calendar ignores a malformed month and shows the current one", async ({ page }) => {
  await page.goto("/dashboard/calendar?month=' or 1=1");
  await expect(page.getByRole("heading", { level: 2 })).toBeVisible();
  await expect(page.getByText("We couldn't load this page")).toHaveCount(0);
});

test("brand check flags banned phrases and suggests a rewrite", async ({ page }) => {
  test.setTimeout(AI_TIMEOUT + 30_000);
  // A brand with rules to check against.
  const name = `Check brand ${Date.now()}`;
  await page.goto("/dashboard/brand/new");
  await page.getByLabel("Brand name").fill(name);
  await page.getByLabel("Tone of voice").fill("Calm, honest, never pushy");
  await page.getByLabel("Phrases to never use").fill("cheapest, guaranteed");
  await page.getByRole("button", { name: "Create brand" }).click();
  await page.waitForURL((u) => /^\/dashboard\/brand\/[0-9a-f-]{36}$/.test(u.pathname));

  await page.goto("/dashboard/brand-check");
  await page.getByLabel("Brand").selectOption({ label: name });
  await page.getByLabel("Copy to check").fill("The CHEAPEST coffee in town!!! Guaranteed happiness or your money back. Buy now!!!");
  const check = page.getByRole("button", { name: "Check against brand" });
  test.skip(await check.isDisabled(), "AI not configured");
  await check.click();
  await expect(page.getByText(/Saved to your library/)).toBeVisible({ timeout: AI_TIMEOUT });
  await expect(page.getByText("Banned phrases found")).toBeVisible();
  for (const p of ["cheapest", "guaranteed"]) await expect(page.getByRole("alert").getByText(p, { exact: true })).toBeVisible();
  // A banned phrase caps the score at 60.
  const label = await page.getByRole("img", { name: /Brand match: \d+\/100/ }).getAttribute("aria-label");
  expect(Number(/(\d+)\/100/.exec(label ?? "")?.[1])).toBeLessThanOrEqual(60);
  await expect(page.getByRole("heading", { name: "Rewrite in the brand's voice" })).toBeVisible();

  await page.goto("/dashboard/library?type=brand_check");
  await expect(page.getByRole("link", { name: new RegExp(name) }).first()).toBeVisible();
});

test("a campaign can be adapted to another language as a new library item", async ({ page }) => {
  test.setTimeout(AI_TIMEOUT * 2 + 30_000);
  await page.goto("/dashboard/create");
  const generate = page.getByRole("button", { name: "Generate campaign" });
  test.skip(await generate.isDisabled(), "AI not configured");
  await page.getByLabel("Campaign name").fill("Bike week");
  await page.getByLabel("Product or service").fill("Lightweight city bikes");
  await page.getByLabel("Target audience").fill("University students");
  await page.getByLabel("Main message").fill("Ride across campus in minutes");
  await generate.click();
  await expect(page.getByText(/Saved to your library/)).toBeVisible({ timeout: AI_TIMEOUT });

  await page.getByRole("button", { name: "Adapt to another language" }).click();
  await page.getByRole("dialog").getByLabel("Language").selectOption("Turkish");
  await page.getByRole("dialog").getByRole("button", { name: "Adapt campaign" }).click();
  await page.waitForURL((u) => /^\/dashboard\/library\/[0-9a-f-]{36}$/.test(u.pathname), { timeout: AI_TIMEOUT });
  await expect(page.getByRole("heading", { name: /\(Turkish\)/ }).first()).toBeVisible();
  expect(await page.locator("main").innerText()).toMatch(/[çğışöüİ]/);
});
