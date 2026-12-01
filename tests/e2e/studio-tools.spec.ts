import { readFile } from "node:fs/promises";
import { expect, test, type Browser, type Page } from "@playwright/test";
import sharp from "sharp";
import { SEED_ASSETS, expectPath, stateFile } from "./support/helpers";

/*
 * Studio tools: client feedback on presentation links, headline polls, the post designer,
 * brand guides, calendar export, the campaign board, palette tool, personal stats, community
 * search and tags, and offline support.
 */

test.describe.configure({ mode: "serial" });

const VERSION = `${SEED_ASSETS.versionedCampaign} v1`;

async function as(browser: Browser, who: "a" | "b" | "visitor", ip?: string) {
  const context = await browser.newContext({ storageState: stateFile(who), ...(ip ? { extraHTTPHeaders: { "x-forwarded-for": ip } } : {}) });
  return { context, page: await context.newPage() };
}

async function openLibraryItem(page: Page, title: string) {
  await page.goto(`/dashboard/library?q=${encodeURIComponent(title)}`);
  await page.getByRole("link", { name: title }).first().click();
  await expectPath(page, /^\/dashboard\/library\/[0-9a-f-]{36}$/);
}

test("a client comments on a slide and approves; the owner sees it and is notified", async ({ browser }) => {
  const { context, page } = await as(browser, "a");
  await openLibraryItem(page, VERSION);
  await page.getByRole("button", { name: "Presentation link" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Create link" }).click();
  const url = new URL(await dialog.getByLabel("Presentation link").inputValue()).pathname;

  const client = await as(browser, "visitor", "198.51.100.31");
  await client.page.goto(url);
  const panel = client.page.getByRole("region", { name: "Feedback" });
  await panel.getByLabel("Your name").fill("Cem Client");
  await panel.getByLabel("Slide").selectOption({ label: "3. Headlines" });
  await panel.getByLabel("Comment").fill("Can headline 2 be shorter?");
  await panel.getByRole("button", { name: "Send comment" }).click();
  await expect(panel.getByText("Can headline 2 be shorter?")).toBeVisible();
  await expect(panel.getByText(/on slide 3 · Headlines/)).toBeVisible();
  await panel.getByRole("button", { name: "Approve campaign" }).click();
  await expect(panel.getByText("Approved by Cem Client")).toBeVisible();
  await client.context.close();

  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Presentation link" }).click();
  await expect(dialog.getByText("Approved by Cem Client")).toBeVisible();
  await expect(dialog.getByText(/1 comments/)).toBeVisible();

  await page.goto("/dashboard/notifications");
  await expect(page.getByText(/A client approved/).first()).toBeVisible();
  await expect(page.getByText(/A client left a comment on/).first()).toBeVisible();
  await context.close();
});

test("a headline poll collects votes live and can be closed", async ({ browser }) => {
  const { context, page } = await as(browser, "a");
  await openLibraryItem(page, VERSION);
  await page.getByRole("button", { name: "Headline poll" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Create poll link" }).click();
  const manager = dialog.getByTestId("poll-manager").first();
  const url = new URL(await manager.getByRole("textbox", { name: "Poll link" }).inputValue()).pathname;

  const voter = await as(browser, "visitor", "198.51.100.41");
  await voter.page.goto(url);
  await expect(voter.page.getByRole("heading", { name: "Which headline would make you click?" })).toBeVisible();
  await voter.page.getByRole("button", { name: /Cold brew, zero queue/ }).click();
  await expect(voter.page.getByText("Live results · 1 votes")).toBeVisible();
  await expect(voter.page.getByText("(your vote)")).toBeVisible();

  // The owner's dialog shows the vote (it refreshes every few seconds).
  await expect(manager.getByText("100% · 1 votes")).toBeVisible({ timeout: 15_000 });
  await manager.getByRole("button", { name: "Close voting" }).click();
  await expect(manager.getByRole("button", { name: "Reopen voting" })).toBeVisible();
  await voter.page.reload();
  await expect(voter.page.getByText("Voting has closed. Here are the final results.")).toBeVisible();
  await voter.context.close();
  await context.close();
});

test("the post designer exports a PNG in the chosen size, with the campaign headline", async ({ browser }) => {
  const { context, page } = await as(browser, "a");
  await openLibraryItem(page, VERSION);
  await page.getByRole("link", { name: "Design a post" }).click();
  await expectPath(page, /^\/dashboard\/designer$/);
  await expect(page.getByLabel("Headline", { exact: true })).toHaveValue("Your first win of the day comes in a can");

  const photo = await sharp({ create: { width: 640, height: 480, channels: 3, background: "#336699" } }).png().toBuffer();
  await page.getByLabel("Add a photo").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: photo });
  await expect(page.getByRole("button", { name: "Remove photo" })).toBeVisible();
  await page.getByRole("button", { name: /Story/ }).click();
  await page.getByRole("button", { name: "Photo + card" }).click();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PNG" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("your-first-win-of-the-day-comes-in-a-can-story.png");
  const meta = await sharp(await readFile(await file.path())).metadata();
  expect([meta.format, meta.width, meta.height]).toEqual(["png", 1080, 1920]);
  await context.close();
});

test("a brand guide link shows colours, fonts and words, and can be revoked", async ({ browser }) => {
  const { context, page } = await as(browser, "a");
  await page.goto("/dashboard/brand");
  await page.getByRole("link", { name: SEED_ASSETS.brand }).first().click();
  await page.getByRole("button", { name: "Brand guide" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Create link" }).click();
  const url = new URL(await dialog.getByLabel("Brand guide link").inputValue()).pathname;

  const visitor = await as(browser, "visitor");
  await visitor.page.goto(url);
  await expect(visitor.page.getByRole("heading", { name: SEED_ASSETS.brand, level: 1 })).toBeVisible();
  await expect(visitor.page.getByText("#C2410C")).toBeVisible();
  await expect(visitor.page.getByText(/Contrast: .*:1 on white/).first()).toBeVisible();
  await expect(visitor.page.getByText("Playfair Display, Inter")).toBeVisible();
  await expect(visitor.page.getByRole("listitem").filter({ hasText: /^cheap$/ })).toBeVisible();
  await expect(visitor.page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  await dialog.getByRole("button", { name: "Remove link" }).click();
  await visitor.page.reload();
  await expect(visitor.page.getByRole("heading", { name: "This page drifted off the canvas." })).toBeVisible();
  await visitor.context.close();
  await context.close();
});

test("the content calendar exports as .ics for the signed-in user only", async ({ browser, request }) => {
  expect((await request.get("/api/calendar/ics")).status()).toBe(401);
  const { context } = await as(browser, "a");
  const res = await context.request.get("/api/calendar/ics");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/calendar");
  expect(res.headers()["content-disposition"]).toContain("cab-content-calendar.ics");
  const body = await res.text();
  expect(body.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
  expect(body.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
  await context.close();
});

test("campaigns move across the workflow board and stay there", async ({ browser }) => {
  const { context, page } = await as(browser, "a");
  await page.goto("/dashboard/campaigns");
  await page.getByRole("link", { name: "Board view" }).click();
  await expectPath(page, /^\/dashboard\/campaigns\/board$/);
  const draft = page.getByRole("region", { name: /Draft/ });
  const card = draft.getByTestId("board-card").filter({ hasText: SEED_ASSETS.versionedCampaign });
  await expect(card).toBeVisible();
  await card.getByLabel(`Move ${SEED_ASSETS.versionedCampaign} to`).selectOption("review");
  await expect(page.getByText(`“${SEED_ASSETS.versionedCampaign}” moved to In review`)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("region", { name: /In review/ }).getByTestId("board-card").filter({ hasText: SEED_ASSETS.versionedCampaign })).toBeVisible();
  await context.close();
});

test("palette tool, personal stats and community search work", async ({ browser }) => {
  const { context, page } = await as(browser, "a");
  await page.goto("/dashboard/tools/palette");
  await page.getByLabel("Colours from").selectOption({ label: SEED_ASSETS.brand });
  await expect(page.getByRole("heading", { name: "Complementary", exact: true })).toBeVisible();
  await expect(page.getByRole("table", { name: "Contrast check" })).toBeVisible();
  await expect(page.getByText("Fails").first()).toBeVisible();

  await page.goto("/dashboard/stats");
  await expect(page.getByText("Generations", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Generations per month" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Generations per month" })).toBeAttached();

  await page.goto("/community/search?q=hero");
  await expect(page.getByRole("status")).toContainText("results for “hero”");
  await expect(page.getByRole("heading", { name: /^Prompts/ })).toBeVisible();
  await page.goto("/community/search");
  const firstTag = page.getByRole("region", { name: "Popular tags" }).getByRole("link").first();
  const tagText = (await firstTag.innerText()).split(/\s/)[0];
  await firstTag.click();
  await expect(page.getByRole("heading", { level: 1, name: tagText })).toBeVisible();
  await context.close();
});

test("offline: visited pages still open, others show the offline page, private copies clear on sign-in page", async ({ browser }) => {
  const { context, page } = await as(browser, "a");
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  // Visit (and so cache) the home page and the library while online, under the service worker.
  await page.reload();
  await page.goto("/dashboard/library");
  await expect(page.getByRole("heading", { name: "Library", level: 1 })).toBeVisible();
  expect(await page.evaluate(async () => (await caches.keys()).some((k) => k.startsWith("cab-private-")))).toBe(true);

  await context.setOffline(true);
  await page.goto("/dashboard/library");
  await expect(page.getByRole("heading", { name: "Library", level: 1 })).toBeVisible();
  await page.goto("/dashboard/usage");
  await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
  await context.setOffline(false);

  // Opening the sign-in page drops private copies.
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  // A read during a navigation throws; treat it as "not yet" and let the poll retry.
  const hasPrivate = () => page.evaluate(async () => (await caches.keys()).some((k) => k.startsWith("cab-private-"))).catch(() => "navigating");
  await expect.poll(hasPrivate).toBe(false);
  await context.close();
});
