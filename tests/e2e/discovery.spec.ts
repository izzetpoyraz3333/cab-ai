import { writeFileSync } from "node:fs";
import { expect, test, type Browser } from "@playwright/test";
import { expectPath, stateFile } from "./support/helpers";

/* Collections, remix chain, badges and SEO surfaces (sitemap, robots, share images). */

test.describe.configure({ mode: "serial" });

const SOURCE = "3D product hero render"; // curated, always public
let collectionUrl = "";
let bobUsername = "";

async function as(browser: Browser, who: "a" | "b") {
  const context = await browser.newContext({ storageState: stateFile(who) });
  return { context, page: await context.newPage() };
}

test("save a community prompt to a new private collection", async ({ browser }) => {
  const { context, page } = await as(browser, "b");
  await page.goto("/community/prompts?category=3d");
  await page.getByRole("link", { name: SOURCE, exact: true }).click();
  await expectPath(page, /^\/community\/prompts\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("New collection").fill("3D ideas");
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(page.getByText("Saved to “3D ideas”")).toBeVisible();
  await expect(dialog.getByRole("checkbox")).toBeChecked();
  await page.keyboard.press("Escape");

  await page.goto("/dashboard/collections");
  await page.getByRole("link", { name: "3D ideas" }).click();
  await expectPath(page, /^\/community\/collections\/[0-9a-f-]{36}$/);
  collectionUrl = page.url();
  await expect(page.getByRole("heading", { name: "3D ideas", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: SOURCE, exact: true })).toBeVisible();
  await context.close();

  // Private: other people and visitors get a 404 page.
  const visitor = await browser.newPage();
  await visitor.goto(collectionUrl);
  await expect(visitor.getByRole("heading", { name: "This page drifted off the canvas." })).toBeVisible();
  await visitor.close();
});

test("making it public shows it to everyone and on the profile", async ({ browser }) => {
  const { context, page } = await as(browser, "b");
  await page.goto(collectionUrl);
  await page.getByRole("button", { name: "Edit collection" }).click();
  await page.getByRole("dialog").getByLabel("Show this collection on my public profile").check();
  await page.getByRole("dialog").getByRole("button", { name: "Save collection" }).click();
  await expect(page.getByText("Collection saved")).toBeVisible();
  await page.goto("/dashboard/settings/profile");
  bobUsername = await page.getByLabel("Username").inputValue();
  await context.close();

  const visitor = await browser.newPage();
  await visitor.goto(collectionUrl);
  await expect(visitor.getByRole("heading", { name: "3D ideas", level: 1 })).toBeVisible();
  await visitor.goto(`/u/${bobUsername}`);
  await expect(visitor.getByRole("link", { name: /3D ideas/ })).toBeVisible();
  await visitor.close();
});

test("a saved copy that is made public links back to its source (remix chain)", async ({ browser }) => {
  const { context, page } = await as(browser, "a");
  await page.goto("/community/prompts?category=3d");
  await page.getByRole("link", { name: SOURCE, exact: true }).click();
  await page.getByRole("button", { name: "Save to my prompts" }).click();
  await expect(page.getByText("Saved to your prompts")).toBeVisible();

  await page.goto("/dashboard/prompts?owner=mine&category=3d");
  const card = page.locator("li").filter({ hasText: SOURCE }).first();
  await card.getByRole("button", { name: `Edit ${SOURCE}` }).click();
  const dialog = page.getByRole("dialog");
  const title = `${SOURCE} — remix ${Date.now()}`;
  await dialog.getByLabel("Title", { exact: true }).fill(title);
  await dialog.getByLabel("Visibility").selectOption("public");
  await dialog.getByRole("button", { name: "Save template" }).click();
  await expect(page.getByText("Template saved")).toBeVisible();
  await context.close();

  const visitor = await browser.newPage();
  await visitor.goto("/community/prompts?sort=new&category=3d");
  await visitor.getByRole("link", { name: title }).click();
  await expect(visitor.getByText("Remix of")).toBeVisible();
  await expect(visitor.getByText("Remix of").getByRole("link", { name: SOURCE, exact: true })).toBeVisible();
  // The remix tree shows the lineage from the original, with this prompt highlighted.
  const tree = visitor.getByRole("tree", { name: "Remix tree" });
  await expect(tree.getByRole("link", { name: SOURCE, exact: true })).toBeVisible();
  await expect(tree.getByRole("treeitem", { selected: true })).toContainText(title);
  await visitor.close();
});

test("robots.txt keeps private areas out and points to the sitemap", async ({ request }) => {
  const res = await request.get("/robots.txt");
  expect(res.status()).toBe(200);
  const text = await res.text();
  for (const path of ["/dashboard", "/admin", "/api/", "/mfa"]) expect(text).toContain(`Disallow: ${path}`);
  expect(text).toMatch(/Sitemap: https?:\/\/.+\/sitemap\.xml/);
});

test("the sitemap lists public content only, with Turkish alternates", async ({ request }) => {
  const res = await request.get("/sitemap.xml");
  expect(res.status()).toBe(200);
  const xml = await res.text();
  expect(xml).toContain("/community/prompts/");
  expect(xml).toMatch(/hreflang="tr"/);
  expect(xml).toContain(`/u/${bobUsername}`);
  expect(xml).toContain(collectionUrl.replace(/^https?:\/\/[^/]+/, ""));
  for (const secret of ["/dashboard", "/admin", "@e2e.example.com"]) expect(xml).not.toContain(secret);
});

test("community pages have a generated share image", async ({ page, request }) => {
  await page.goto("/community/prompts?category=3d");
  await page.getByRole("link", { name: SOURCE, exact: true }).click();
  const og = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(og).toMatch(/opengraph-image/);
  const res = await request.get(new URL(og!).pathname + new URL(og!).search);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("image/png");
  const body = await res.body();
  expect(body.subarray(1, 4).toString("ascii")).toBe("PNG");
  writeFileSync(test.info().outputPath("og.png"), body);
});
