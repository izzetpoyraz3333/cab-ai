import { expect, test, type Browser, type Page } from "@playwright/test";
import { SEED_ASSETS, expectPath, stateFile } from "./support/helpers";

/*
 * Portfolio and engagement layer: "How it's built", public status + health check, the setup
 * checklist, brief templates, version compare, keyboard shortcuts, pinned posts, the weekly
 * digest opt-in and its cron endpoint, and the live notification count.
 */

const CRON_SECRET = "e2e-cron-secret-not-for-production-0001";

async function as(browser: Browser, who: "a" | "b" | "visitor") {
  const context = await browser.newContext({ storageState: stateFile(who) });
  return { context, page: await context.newPage() };
}

async function openLibraryItem(page: Page, title: string) {
  await page.goto(`/dashboard/library?q=${encodeURIComponent(title)}`);
  await page.getByRole("link", { name: title }).first().click();
  await expectPath(page, /^\/dashboard\/library\/[0-9a-f-]{36}$/);
}

test("the engineering page explains the architecture, security and tests", async ({ browser }) => {
  const { context, page } = await as(browser, "visitor");
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "How it is built" }).click();
  await expectPath(page, /^\/built$/);
  await expect(page.getByRole("heading", { name: "How Cab Ai is built", level: 1 })).toBeVisible();
  await expect(page.getByRole("img", { name: "Next.js app" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Defence in depth" })).toBeVisible();
  await expect(page.getByText("Row-level security", { exact: true })).toBeVisible();
  await context.close();
});

test("the status page and health check report live component state", async ({ browser, request }) => {
  const { context, page } = await as(browser, "visitor");
  await page.goto("/status");
  await expect(page.getByRole("status").filter({ hasText: "All systems operational" })).toBeVisible();
  await expect(page.getByText("Database", { exact: true })).toBeVisible();
  await expect(page.getByText(/^\d+ ms$/).first()).toBeVisible();
  await expect(page.getByText("Aggregate counts only — no user data is shown or used here.")).toBeVisible();
  await context.close();

  const health = await request.get("/api/health");
  expect(health.status()).toBe(200);
  expect(await health.json()).toMatchObject({ ok: true, database: { up: true } });
  expect(health.headers()["cache-control"]).toContain("no-store");
});

test("the dashboard shows a setup checklist that can be hidden", async ({ browser }) => {
  const { context, page } = await as(browser, "b");
  await page.goto("/dashboard");
  const checklist = page.getByRole("region", { name: "Get the most out of Cab Ai" });
  await expect(checklist).toBeVisible();
  await expect(checklist.getByRole("progressbar")).toBeVisible();
  await expect(checklist.getByRole("link", { name: /Create your brand profile/ })).toBeVisible();
  await checklist.getByRole("button", { name: "Hide checklist" }).click();
  await expect(checklist).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("region", { name: "Get the most out of Cab Ai" })).toHaveCount(0);
  await context.close();
});

test("brief templates fill Campaign Studio", async ({ browser }) => {
  const { context, page } = await as(browser, "a");
  await page.goto("/dashboard/create");
  await page.getByRole("group", { name: "Start from a template" }).getByRole("button", { name: "Black Friday" }).click();
  await expect(page.getByLabel("Campaign name")).toHaveValue("Black Friday sale");
  await expect(page.getByLabel("Objective")).toHaveValue("sales");
  await context.close();
});

test("two campaign versions can be compared word by word", async ({ browser }) => {
  const { context, page } = await as(browser, "a");
  await page.goto("/dashboard/campaigns");
  await page.getByRole("link", { name: SEED_ASSETS.versionedCampaign }).first().click();
  await page.getByRole("link", { name: "Compare versions" }).click();
  await expectPath(page, /^\/dashboard\/campaigns\/[0-9a-f-]{36}\/compare$/);
  await expect(page.getByRole("heading", { name: "Compare versions", level: 1 })).toBeVisible();
  await expect(page.locator("ins").filter({ hasText: "small" }).first()).toBeVisible();
  await expect(page.locator("del").filter({ hasText: "queue" }).first()).toBeVisible();
  await expect(page.getByText(/^\d+% unchanged$/)).toBeVisible();
  await context.close();
});

test("keyboard shortcuts: ? opens the help, G then L opens the library", async ({ browser }) => {
  const { context, page } = await as(browser, "a");
  await page.goto("/dashboard");
  await page.waitForLoadState("networkidle");
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("g");
  await page.keyboard.press("l");
  await expectPath(page, /^\/dashboard\/library$/);
  // Typing in a field never triggers shortcuts.
  await page.getByRole("searchbox").first().fill("gl");
  await expectPath(page, /^\/dashboard\/library$/);
  await context.close();
});

test("a post pinned to the profile is shown first under Pinned", async ({ browser }) => {
  const { context, page } = await as(browser, "a");
  await openLibraryItem(page, SEED_ASSETS.pinVisual);
  await page.getByRole("button", { name: "Share to community" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Publish" }).click();
  await page.getByRole("button", { name: "View post" }).click();
  await expectPath(page, /^\/community\/posts\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Pin to profile" }).click();
  await expect(page.getByText("Pinned to your profile")).toBeVisible();
  await expect(page.getByRole("button", { name: "Unpin" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("link", { name: /Alice Tester/ }).first().click();
  await expectPath(page, /^\/u\/[a-z0-9_]+$/);
  const pinned = page.locator("div").filter({ has: page.getByRole("heading", { name: "Pinned", level: 3 }) }).last();
  await expect(pinned.getByRole("link", { name: SEED_ASSETS.pinVisual })).toBeVisible();
  await context.close();
});

test("the weekly digest is opt-in and the cron endpoint is protected", async ({ browser, request }) => {
  const { context, page } = await as(browser, "b");
  await page.goto("/dashboard/settings/privacy");
  const toggle = page.getByRole("switch", { name: "Weekly digest email" });
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await toggle.click();
  await expect(page.getByText("Weekly digest turned on")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("switch", { name: "Weekly digest email" })).toHaveAttribute("aria-checked", "true");
  await context.close();

  expect((await request.post("/api/cron/digest")).status()).toBe(401);
  expect((await request.post("/api/cron/digest", { headers: { authorization: "Bearer wrong-secret-wrong-secret-00" } })).status()).toBe(401);
  const ok = await request.post("/api/cron/digest", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  expect(ok.status()).toBe(200);
  const body = await ok.json();
  expect(body.sent + body.skipped).toBeGreaterThanOrEqual(1);
  // Each member gets at most one digest per six days.
  const again = await (await request.post("/api/cron/digest", { headers: { authorization: `Bearer ${CRON_SECRET}` } })).json();
  expect(again).toMatchObject({ sent: 0, skipped: 0 });
});

test("the live notification count is available to the signed-in user only", async ({ browser, request }) => {
  const anon = await request.get("/api/notifications/unread");
  expect(await anon.json()).toMatchObject({ ok: true, count: 0 });
  const { context } = await as(browser, "a");
  const res = await context.request.get("/api/notifications/unread");
  expect(res.status()).toBe(200);
  expect(typeof (await res.json()).count).toBe("number");
  await context.close();
});
