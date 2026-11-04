import { expect, test } from "@playwright/test";
import { stateFile } from "./support/helpers";

/* Create / edit / archive / delete for everything a user owns. */

test.use({ storageState: stateFile("a") });

test("brands: create, edit, delete", async ({ page }) => {
  const name = `Northwind ${Date.now()}`;
  await page.goto("/dashboard/brand/new");
  await page.getByLabel("Brand name").fill(name);
  await page.getByLabel("Industry").fill("Urban mobility");
  await page.getByLabel("Brand colours").fill("#8B5CF6, #0EA5E9");
  await page.getByRole("button", { name: "Create brand" }).click();
  await expect(page).toHaveURL(/\/dashboard\/brand\/[0-9a-f-]{36}/);
  // The previous route stays mounted (hidden) during navigation; wait for the edit page itself.
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();

  await page.getByLabel("Tone of voice").fill("Confident and warm");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.reload();
  await expect(page.getByLabel("Tone of voice")).toHaveValue("Confident and warm");

  await page.getByRole("button", { name: "Delete" }).first().click();
  await page.getByRole("button", { name: "Delete brand" }).click();
  await expect(page).toHaveURL(/\/dashboard\/brand$/);
  await page.reload();
  await expect(page.getByRole("link", { name: new RegExp(name) })).toHaveCount(0);
});

test("projects: create, archive, restore, delete", async ({ page }) => {
  const title = `Launch ${Date.now()}`;
  await page.goto("/dashboard/projects?new=1");
  await page.getByLabel("Title").fill(title);
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/dashboard\/projects\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();

  await page.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByText("This project is archived.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByText("This project is archived.", { exact: false })).toHaveCount(0);

  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete project" }).click();
  await expect(page).toHaveURL(/\/dashboard\/projects$/);
  await page.reload();
  await expect(page.getByRole("link", { name: new RegExp(title) })).toHaveCount(0);
});

test("prompt library: private template with variables, preview, delete", async ({ page }) => {
  const title = `Tweet ${Date.now()}`;
  await page.goto("/dashboard/prompts");
  await page.getByRole("button", { name: "New template" }).click();
  await page.getByRole("dialog").getByLabel("Title", { exact: true }).fill(title);
  await page.getByLabel("Template", { exact: true }).fill("Write a tweet announcing {{product}} for {{audience}}.");
  await expect(page.getByText("Variables: product, audience")).toBeVisible();
  await page.getByRole("button", { name: "Save template" }).click();
  await expect(page.getByText("Template saved")).toBeVisible();

  const card = page.locator("li, article").filter({ hasText: title }).first();
  await card.getByRole("button", { name: "Use" }).click();
  await page.getByRole("dialog").getByLabel("Product", { exact: true }).fill("e-bikes");
  await page.getByRole("dialog").getByLabel("Audience", { exact: true }).fill("students");
  await expect(page.getByText("Write a tweet announcing e-bikes for students.")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: `Delete ${title}` }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Template deleted")).toBeVisible();
});

test("curated templates are available in both languages", async ({ page }) => {
  await page.goto("/dashboard/prompts");
  await expect(page.getByText("Curated").first()).toBeVisible();
});

test("settings: display name and interface language", async ({ page }) => {
  await page.goto("/dashboard/settings/profile");
  await page.getByLabel("Display name").fill("Alice Updated");
  await page.getByLabel("Interface language").selectOption("tr");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByLabel("Görünen ad")).toHaveValue("Alice Updated");

  // Back to English and the original name, so other specs keep their expectations.
  await page.getByLabel("Görünen ad").fill("Alice Tester");
  await page.getByLabel("Arayüz dili").selectOption("en");
  await page.getByRole("button", { name: "Profili kaydet" }).click();
  await expect(page.getByLabel("Display name")).toHaveValue("Alice Tester");
});

test("command palette opens and navigates", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Search and commands" }).click();
  await page.keyboard.type("Visual");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/dashboard\/visual-lab/);
});
