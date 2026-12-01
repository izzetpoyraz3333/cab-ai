import { expect, test, type Browser, type Page } from "@playwright/test";
import { SEED_ASSETS, expectPath, stateFile } from "./support/helpers";

/*
 * The "wow" layer: ad previews, presentation links, challenges, brand import, the home-page
 * demo and 3D showcase, USDZ export and the installable app manifest. None of these tests
 * spend AI quota: the demo's provider answer is mocked in the browser.
 */

test.describe.configure({ mode: "serial" });

async function as(browser: Browser, who: "a" | "b" | "visitor") {
  const context = await browser.newContext({ storageState: stateFile(who) });
  return { context, page: await context.newPage() };
}

async function openLibraryItem(page: Page, title: string) {
  await page.goto(`/dashboard/library?q=${encodeURIComponent(title)}`);
  await page.getByRole("link", { name: title }).first().click();
  await expectPath(page, /^\/dashboard\/library\/[0-9a-f-]{36}$/);
}

let shareUrl = "";

test("a campaign shows ad previews in four formats with variations and limits", async ({ browser }) => {
  const { context, page } = await as(browser, "a");
  await openLibraryItem(page, SEED_ASSETS.campaign);
  const previews = page.getByRole("region", { name: "Ad previews" });
  await expect(previews).toBeVisible();
  const frame = previews.getByTestId("ad-preview");
  await expect(frame).toContainText("Your first win of the day comes in a can");
  // The feed frame uses the Instagram adaptation; the caption folds with "more".
  await expect(frame).toContainText("Small wins, cold brewed");

  await previews.getByRole("button", { name: "2", exact: true }).click();
  await expect(frame).toContainText("Cold brew, zero queue");

  for (const tab of ["Story", "Professional", "Microblog"]) {
    await previews.getByRole("tab", { name: tab }).click();
    await expect(previews.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true");
  }
  await expect(previews.getByTestId("micro-count")).toHaveText(/^\d+\/280 characters$/);
  await previews.getByRole("button", { name: "Palette 2" }).click();
  await expect(previews.getByRole("button", { name: "Palette 2" })).toHaveAttribute("aria-pressed", "true");
  await context.close();
});

test("a campaign can be shared as a presentation link, viewed anonymously and revoked", async ({ browser }) => {
  const { context, page } = await as(browser, "a");
  await openLibraryItem(page, SEED_ASSETS.campaign);
  await page.getByRole("button", { name: "Presentation link" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("There is no link yet.")).toBeVisible();
  await dialog.getByRole("button", { name: "Create link" }).click();
  const input = dialog.getByLabel("Presentation link");
  await expect(input).toHaveValue(/\/share\/[0-9a-f]{32}$/);
  shareUrl = new URL(await input.inputValue()).pathname;

  const visitor = await as(browser, "visitor");
  const res = await visitor.page.goto(shareUrl);
  expect(res?.status()).toBe(200);
  await expect(visitor.page.getByRole("heading", { name: "Small wins, cold brewed", level: 1 })).toBeVisible();
  await expect(visitor.page.getByText("Cold brew, zero queue")).toBeVisible();
  await expect(visitor.page.getByRole("button", { name: "Save as PDF" })).toBeVisible();
  await expect(visitor.page.getByRole("region", { name: "Ad previews" })).toBeVisible();
  // Not indexed, and nothing private leaks (no email, no brand voice settings).
  await expect(visitor.page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  expect(await visitor.page.content()).not.toContain("alice@e2e.example.com");

  // The owner sees the view count; revoking kills the link.
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Presentation link" }).click();
  await expect(dialog.getByText(/^[1-9]\d* views · \d+ comments$/)).toBeVisible();
  await dialog.getByRole("button", { name: "Remove link" }).click();
  await expect(page.getByText("Link removed — it no longer works")).toBeVisible();
  await visitor.page.goto(shareUrl);
  await expect(visitor.page.getByRole("heading", { name: "This page drifted off the canvas." })).toBeVisible();
  // Malformed tokens are a plain 404 too.
  await visitor.page.goto("/share/not-a-token");
  await expect(visitor.page.getByRole("heading", { name: "This page drifted off the canvas." })).toBeVisible();
  await visitor.context.close();
  await context.close();
});

test("the open challenge is listed with a live countdown and an empty leaderboard", async ({ browser }) => {
  const { context, page } = await as(browser, "visitor");
  await page.goto("/community");
  await page.getByRole("link", { name: /Current challenge.*Retro future/ }).click();
  await expectPath(page, /^\/community\/challenges\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Retro future", level: 1 })).toBeVisible();
  await expect(page.getByRole("timer")).toHaveText(/\d+d \d{2}:\d{2}:\d{2} left/);
  await expect(page.getByRole("heading", { name: "Leaderboard" })).toBeVisible();

  await page.getByRole("link", { name: "All challenges" }).click();
  await expectPath(page, /^\/community\/challenges$/);
  await expect(page.getByRole("link", { name: "Retro future" })).toBeVisible();
  await context.close();
});

test("a member enters the challenge from the share dialog and tops the leaderboard", async ({ browser }) => {
  const { context, page } = await as(browser, "b");
  await openLibraryItem(page, SEED_ASSETS.challengeEntry);
  await page.getByRole("button", { name: "Share to community" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Enter a challenge").selectOption({ label: "Retro future" });
  await dialog.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Published to the community")).toBeVisible();

  await page.goto("/community/challenges");
  await page.getByRole("link", { name: "Retro future" }).click();
  await expect(page.getByText("You're in — good luck!")).toBeVisible();
  const leaderboard = page.getByRole("region", { name: "Leaderboard" });
  await expect(leaderboard.getByRole("heading", { name: `Rank 1: ${SEED_ASSETS.challengeEntry}` })).toBeVisible();
  await context.close();
});

test("brand import refuses private network addresses", async ({ browser }) => {
  const { context, page } = await as(browser, "a");
  await page.goto("/dashboard/brand/new");
  await expect(page.getByRole("heading", { name: "Fill from your website" })).toBeVisible();
  for (const url of ["http://127.0.0.1:3000", "localhost", "http://169.254.169.254/latest/meta-data"]) {
    await page.getByLabel("Website address").fill(url);
    await page.getByRole("button", { name: "Read website" }).click();
    await expect(page.getByText("That address can't be read. Use a public website.").last()).toBeVisible();
  }
  await context.close();
});

test("the home-page demo validates, shows results in the ad previews and explains limits", async ({ browser }) => {
  const { context, page } = await as(browser, "visitor");
  await page.goto("/");
  const demo = page.locator("#demo");
  await expect(demo.getByRole("heading", { name: "A campaign in about 20 seconds" })).toBeVisible();

  // Server-side validation (no AI call is made for an invalid brief).
  await demo.getByRole("button", { name: "Generate my campaign" }).click();
  await expect(demo.getByText("Describe who this is for.")).toBeVisible();

  // A successful answer (mocked) is rendered in the previews.
  const content = {
    summary: "s",
    concept: { name: "Demo concept", description: "Demo description" },
    headlines: ["Demo headline one", "Demo headline two"],
    primaryTexts: ["Primary one", "Primary two"],
    callsToAction: ["Try it"],
    audienceMessaging: [{ segment: "All", message: "Hello" }],
    platformAdaptations: [{ platform: "Instagram", copy: "Insta copy", notes: "" }],
    creativeDirection: { visualStyle: "Bright", imageIdeas: ["Idea"], colorNotes: "" },
    hashtags: [],
  };
  await page.route("**/api/demo/campaign", (route) => route.fulfill({ json: { ok: true, content } }));
  await demo.getByRole("button", { name: "Use an example" }).click();
  await demo.getByRole("button", { name: "Generate my campaign" }).click();
  await expect(demo.getByRole("region", { name: "Ad previews" })).toContainText("Demo headline one");
  await expect(demo.getByRole("link", { name: "Create a free account" })).toBeVisible();

  // The per-visitor limit message.
  await page.unroute("**/api/demo/campaign");
  await page.route("**/api/demo/campaign", (route) => route.fulfill({ status: 429, json: { ok: false, error: { code: "rate_limited" } } }));
  await demo.getByRole("button", { name: "Generate my campaign" }).click();
  await expect(demo.getByRole("alert")).toHaveText("You've used today's free demo runs. Create a free account to keep going.");
  await context.close();
});

test("the demo API rejects cross-site requests and malformed briefs", async ({ request }) => {
  const cross = await request.post("/api/demo/campaign", { headers: { origin: "https://evil.example" }, data: { product: "x" } });
  expect(cross.status()).toBe(401);
  const bad = await request.post("/api/demo/campaign", { data: { product: "a", audience: "b", platform: "fax" } });
  expect(bad.status()).toBe(400);
  expect((await bad.json()).error.code).toBe("invalid_input");
});

test("the home page renders the live 3D scene", async ({ browser }) => {
  const { context, page } = await as(browser, "visitor");
  await page.goto("/");
  // The home-page viewer loads three.js only near the viewport. Scroll without waiting for
  // layout stability (the animated tour above keeps moving).
  const viewer = page.getByTestId("scene-viewer");
  await viewer.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect(viewer).toHaveAttribute("data-status", /ready|unsupported/, { timeout: 30_000 });
  await context.close();
});

test("3D scenes export as .usdz; the AR button only appears where AR works", async ({ browser }) => {
  const { context, page } = await as(browser, "a");
  await openLibraryItem(page, SEED_ASSETS.scene);
  await expect(page.getByTestId("scene-viewer")).toHaveAttribute("data-status", "ready", { timeout: 20_000 });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download .usdz" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("seed-coffee-scene.usdz");
  const path = await file.path();
  const { readFile } = await import("node:fs/promises");
  const bytes = await readFile(path);
  expect(bytes.subarray(0, 2).toString("latin1")).toBe("PK"); // USDZ is a zip archive
  await expect(page.getByRole("button", { name: "View in AR" })).toHaveCount(0); // desktop Chromium has no AR
  await context.close();
});

test("the app is installable: manifest and icons are served", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.status()).toBe(200);
  const manifest = await res.json();
  expect(manifest).toMatchObject({ short_name: "Cab Ai", display: "standalone", start_url: "/dashboard" });
  for (const icon of manifest.icons as { src: string }[]) {
    const r = await request.get(icon.src);
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toContain("image/png");
  }
});
