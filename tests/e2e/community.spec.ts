import { expect, test, type Browser, type Page } from "@playwright/test";
import { SEED_ASSETS, expectPath, stateFile } from "./support/helpers";

/*
 * Two real accounts interacting: publish → discover → like → comment → save → notify →
 * follow → share work → 3D renders in the showcase. Anonymous visitors can browse but are
 * sent to sign-in for any interaction.
 */

test.describe.configure({ mode: "serial" });

const PROMPT_TITLE = `Community launch tweet ${Date.now()}`;
let promptUrl = "";
let aliceUsername = "";
let visualPostUrl = "";

async function as(browser: Browser, who: "a" | "b") {
  const context = await browser.newContext({ storageState: stateFile(who) });
  return { context, page: await context.newPage() };
}

async function openLibraryItem(page: Page, title: string) {
  await page.goto(`/dashboard/library?q=${encodeURIComponent(title)}`);
  await page.getByRole("link", { name: title }).first().click();
  await expectPath(page, /^\/dashboard\/library\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: title }).first()).toBeVisible();
}

async function share(page: Page, caption: string) {
  await page.getByRole("button", { name: "Share to community" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Caption").fill(caption);
  await dialog.getByLabel("Tags").fill("coffee, e2e");
  await dialog.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Published to the community")).toBeVisible();
  await page.getByRole("button", { name: "View post" }).click();
  await expectPath(page, /^\/community\/posts\/[0-9a-f-]{36}$/);
  return page.url();
}

test("Alice has a public profile address", async ({ browser }) => {
  const { context, page } = await as(browser, "a");
  await page.goto("/dashboard/settings/profile");
  aliceUsername = await page.getByLabel("Username").inputValue();
  expect(aliceUsername).toMatch(/^[a-z0-9_]{3,24}$/);
  await context.close();
});

test("Alice publishes a prompt to the community", async ({ browser }) => {
  const { context, page } = await as(browser, "a");
  await page.goto("/dashboard/prompts");
  await page.getByRole("button", { name: "New template" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title", { exact: true }).fill(PROMPT_TITLE);
  await dialog.getByLabel("Template", { exact: true }).fill("Write a launch tweet for {{product}} aimed at {{audience}}.");
  await dialog.getByLabel("Visibility").selectOption("public");
  await dialog.getByRole("button", { name: "Save template" }).click();
  await expect(page.getByText("Template saved")).toBeVisible();
  await expect(page.locator("li").filter({ hasText: PROMPT_TITLE }).getByText("Public", { exact: true })).toBeVisible();
  await context.close();
});

test("visitors can discover it but must sign in to interact", async ({ page }) => {
  await page.goto("/community/prompts?sort=new");
  await page.getByRole("link", { name: PROMPT_TITLE }).click();
  await expectPath(page, /^\/community\/prompts\/[0-9a-f-]{36}$/);
  promptUrl = page.url();
  await expect(page.getByRole("heading", { name: PROMPT_TITLE, level: 1 })).toBeVisible();
  await expect(page.getByText("Sign in to join the conversation.")).toBeVisible();
  await page.getByRole("link", { name: /Sign in to like/ }).click();
  await expectPath(page, /^\/login$/);
  expect(new URL(page.url()).searchParams.get("next")).toMatch(/^\/community\/prompts\//);
});

test("Bob likes, comments on and saves the prompt", async ({ browser }) => {
  const { context, page } = await as(browser, "b");
  await page.goto(promptUrl);
  const like = page.getByRole("button", { name: /^Like \(/ });
  await like.click();
  await expect(page.getByRole("button", { name: /^Liked \(1 likes\)/ })).toHaveAttribute("aria-pressed", "true");

  await page.getByLabel("Add a comment").fill("Great structure — using this for my bakery.");
  await page.getByRole("button", { name: "Post comment" }).click();
  await expect(page.getByText("Great structure — using this for my bakery.")).toBeVisible();

  await page.getByRole("button", { name: "Save to my prompts" }).click();
  await expect(page.getByText("Saved to your prompts")).toBeVisible();
  await page.goto("/dashboard/prompts?owner=mine");
  await expect(page.getByRole("heading", { name: PROMPT_TITLE })).toBeVisible();

  // The like survives a reload and is counted once.
  await page.goto(promptUrl);
  await expect(page.getByRole("button", { name: /^Liked \(1 likes\)/ })).toBeVisible();
  await context.close();
});

test("Alice is notified of the like, comment and save", async ({ browser }) => {
  const { context, page } = await as(browser, "a");
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: /new notifications/ })).toBeVisible();
  await page.goto("/dashboard/notifications");
  for (const text of [/liked your prompt/, /commented on your prompt/, /saved your prompt/]) {
    await expect(page.getByText(text).first()).toBeVisible();
  }
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByText("Unread", { exact: true })).toHaveCount(0);
  await context.close();
});

test("Bob follows Alice from her public profile", async ({ browser }) => {
  const { context, page } = await as(browser, "b");
  await page.goto(`/u/${aliceUsername}`);
  await expect(page.getByRole("heading", { name: "Alice Tester", level: 1 })).toBeVisible();
  await expect(page.getByText(PROMPT_TITLE)).toBeVisible();
  await page.getByRole("button", { name: "Follow" }).click();
  await expect(page.getByRole("button", { name: "Following" })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByText("1 followers")).toBeVisible();
  await context.close();
});

test("Alice shares an image prompt; it shows in the following feed and can be liked and discussed", async ({ browser }) => {
  const alice = await as(browser, "a");
  await openLibraryItem(alice.page, SEED_ASSETS.communityVisual);
  visualPostUrl = await share(alice.page, "My go-to coffee shot.");
  await expect(alice.page.getByText("My go-to coffee shot.")).toBeVisible();
  // Sharing the same item twice is refused.
  await openLibraryItem(alice.page, SEED_ASSETS.communityVisual);
  await alice.page.getByRole("button", { name: "Share to community" }).click();
  await alice.page.getByRole("dialog").getByRole("button", { name: "Publish" }).click();
  await expect(alice.page.getByText("Already done.")).toBeVisible();
  await alice.context.close();

  const bob = await as(browser, "b");
  await bob.page.goto("/community?sort=following");
  await expect(bob.page.getByRole("link", { name: SEED_ASSETS.communityVisual })).toBeVisible();
  await bob.page.goto(visualPostUrl);
  await bob.page.getByRole("button", { name: /^Like \(/ }).click();
  await expect(bob.page.getByRole("button", { name: /^Liked/ })).toBeVisible();
  await bob.page.getByLabel("Add a comment").fill("Lovely light!");
  await bob.page.getByRole("button", { name: "Post comment" }).click();
  await expect(bob.page.getByText("Lovely light!")).toBeVisible();
  await bob.context.close();
});

test("anyone can view the shared post without signing in", async ({ page }) => {
  await page.goto(visualPostUrl);
  await expect(page.getByRole("heading", { name: SEED_ASSETS.communityVisual, level: 1 })).toBeVisible();
  await expect(page.getByText("Lovely light!")).toBeVisible();
  await expect(page.getByText(/This is a prompt, not an image/)).toBeVisible();
});

test("a shared 3D scene renders live in the showcase and exports as .glb", async ({ browser }) => {
  const alice = await as(browser, "a");
  await openLibraryItem(alice.page, SEED_ASSETS.scene);
  await expect(alice.page.getByTestId("scene-viewer")).toHaveAttribute("data-status", "ready", { timeout: 20_000 });
  const url = await share(alice.page, "Cosy corner in 3D.");
  await alice.context.close();

  const visitor = await browser.newPage();
  await visitor.goto(url);
  const viewer = visitor.getByTestId("scene-viewer");
  await expect(viewer).toHaveAttribute("data-status", "ready", { timeout: 20_000 });
  await expect(viewer.locator("canvas")).toHaveCount(1);
  const download = visitor.waitForEvent("download");
  await visitor.getByRole("button", { name: "Download .glb" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("seed-coffee-scene.glb");
  const path = await file.path();
  const { readFileSync } = await import("node:fs");
  // A binary glTF starts with the ASCII magic "glTF".
  expect(readFileSync(path).subarray(0, 4).toString("ascii")).toBe("glTF");
  await visitor.close();
});

test("the showcase lists shared work and filters by type", async ({ page }) => {
  await page.goto("/community?sort=new&kind=scene_3d");
  await expect(page.getByRole("link", { name: SEED_ASSETS.scene })).toBeVisible();
  await expect(page.getByRole("link", { name: SEED_ASSETS.communityVisual })).toHaveCount(0);
  await page.goto("/community?sort=new");
  await expect(page.getByRole("link", { name: SEED_ASSETS.communityVisual })).toBeVisible();
});
