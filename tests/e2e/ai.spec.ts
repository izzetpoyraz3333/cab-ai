import { expect, test } from "@playwright/test";
import { AI_TIMEOUT, stateFile } from "./support/helpers";

/*
 * Live AI through the real UI: brief → server → Gemini → validated result → saved to the
 * library → credits charged → history. Needs GEMINI_API_KEY in .env.local; without it the
 * test checks the accurate "not configured" state instead.
 */

test.describe.configure({ mode: "serial" });
test.use({ storageState: stateFile("a") });

const BRAND = `Kuzey Kahve ${Date.now()}`;

test("brand profile for on-brand generation", async ({ page }) => {
  await page.goto("/dashboard/brand/new");
  await page.getByLabel("Brand name").fill(BRAND);
  await page.getByLabel("Tone of voice").fill("Warm, witty, never salesy");
  await page.getByLabel("Phrases to never use").fill("en ucuz, garanti");
  await page.getByRole("button", { name: "Create brand" }).click();
  await expect(page).toHaveURL(/\/dashboard\/brand\/[0-9a-f-]{36}/);
  await expect(page.getByText("Brand profile created.", { exact: false })).toBeVisible();
});

test("Campaign Studio generates, saves and charges credits", async ({ page }) => {
  test.setTimeout(AI_TIMEOUT + 30_000);
  await page.goto("/dashboard/create");
  const generate = page.getByRole("button", { name: "Generate campaign" });
  if (await generate.isDisabled()) {
    await expect(page.getByText(/isn't configured on this server/i)).toBeVisible();
    test.skip(true, "GEMINI_API_KEY not configured");
  }
  await page.getByLabel("Campaign name").fill("Sonbahar lansmanı");
  await page.getByLabel("Brand").selectOption({ label: BRAND });
  await page.getByLabel("Product or service").fill("Aylık filtre kahve aboneliği");
  await page.getByLabel("Target audience").fill("Evden çalışan genç profesyoneller");
  await page.getByLabel("Main message").fill("Her ay taze kavrulmuş kahve kapında");
  await page.getByLabel("Output language").selectOption("Turkish");
  await generate.click();

  await expect(page.getByText(/Saved to your library/)).toBeVisible({ timeout: AI_TIMEOUT });
  await expect(page.getByRole("heading", { name: "Headlines" })).toBeVisible();
  const body = (await page.locator("main").innerText()).toLocaleLowerCase("tr");
  expect(body).not.toContain("en ucuz");
  expect(body).not.toContain("garanti");

  await page.goto("/dashboard/library");
  await expect(page.getByRole("link", { name: /Sonbahar lansmanı/ }).first()).toBeVisible();
  await page.goto("/dashboard/history");
  await expect(page.getByText("Succeeded").first()).toBeVisible();
  await page.goto("/dashboard/usage");
  await expect(page.getByText(/5 \/ 1,?000 credits used|\b5\b.*credits used/).first()).toBeVisible();
});

test("library item: favorite, appears in favorites, export", async ({ page }) => {
  await page.goto("/dashboard/library");
  await page.getByRole("link", { name: /Sonbahar lansmanı/ }).first().click();
  await expect(page).toHaveURL(/\/dashboard\/library\/[0-9a-f-]{36}/);
  await page.getByRole("button", { name: "Favorite", exact: true }).click();
  await expect(page.getByRole("button", { name: "Favorited" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Export" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Structured data (.json)" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/.json$/);
  await page.goto("/dashboard/favorites");
  await expect(page.getByRole("link", { name: /Sonbahar lansmanı/ }).first()).toBeVisible();
});

test("Visual Lab builds an image prompt", async ({ page }) => {
  test.setTimeout(AI_TIMEOUT + 30_000);
  await page.goto("/dashboard/visual-lab");
  const build = page.getByRole("button", { name: "Build image prompt" });
  test.skip(await build.isDisabled(), "AI not configured");
  await page.getByLabel("Describe the image").fill("A ceramic coffee cup on a wooden desk next to a laptop, soft morning light");
  await build.click();
  await expect(page.getByText(/Saved to your library/)).toBeVisible({ timeout: AI_TIMEOUT });
  await expect(page.getByRole("heading", { name: "Image prompt" }).first()).toBeVisible();
  await expect(page.getByText("This is a prompt, not an image.", { exact: false })).toBeVisible();
});

test("Assistant answers and drafts a brief in the interface language", async ({ page }) => {
  test.setTimeout(AI_TIMEOUT + 30_000);
  await page.goto("/dashboard/assistant");
  const ask = page.getByRole("button", { name: "Ask", exact: true });
  await page.getByLabel("Ask the assistant").fill("Help me draft a campaign brief for a summer sale at my coffee shop.");
  test.skip(await ask.isDisabled(), "AI not configured");
  await ask.click();
  await expect(page.getByRole("link", { name: "Use this draft in Campaign Studio" })).toBeVisible({ timeout: AI_TIMEOUT });
  await page.getByRole("link", { name: "Use this draft in Campaign Studio" }).click();
  await expect(page).toHaveURL(/\/dashboard\/create\?/);
  await expect(page.getByLabel("Campaign name")).not.toHaveValue("");
});

test("3D Lab composes a scene that renders and is saved", async ({ page }) => {
  test.setTimeout(AI_TIMEOUT + 30_000);
  await page.goto("/dashboard/3d-lab");
  const build = page.getByRole("button", { name: "Build 3D scene" });
  test.skip(await build.isDisabled(), "AI not configured");
  await page.getByLabel("Describe the scene").fill("A small red rocket standing on a launch pad on the moon, with two craters nearby");
  await page.getByLabel("Style").selectOption("Low-poly");
  await page.getByLabel("Environment").selectOption("space");
  await build.click();
  await expect(page.getByText(/Saved to your library/)).toBeVisible({ timeout: AI_TIMEOUT });
  await expect(page.getByTestId("scene-viewer")).toHaveAttribute("data-status", "ready", { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "Mesh prompt for text-to-3D tools" })).toBeVisible();
  await page.goto("/dashboard/library?type=scene_3d");
  await expect(page.getByText("3D scene").first()).toBeVisible();
});
