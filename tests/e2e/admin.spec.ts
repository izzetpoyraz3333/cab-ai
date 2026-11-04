import { expect, test, type Page } from "@playwright/test";
import { E2E_USERS, SEED_ASSETS, enrollTotp, signIn, stateFile } from "./support/helpers";

/* The administrator journey: mandatory 2FA, every admin page, a critical action and its audit trail. */

test.describe.configure({ mode: "serial" });

let page: Page;
const used = new Set<string>();

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
});
test.afterAll(async () => page.close());

test("an admin must set up 2FA before the panel opens", async () => {
  await signIn(page, E2E_USERS.admin, { expectUrl: /\/(mfa|admin|dashboard)/ });
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/mfa/);
  await expect(page.getByText("Administrator accounts must use two-step verification.")).toBeVisible();
  await enrollTotp(page, used);
  await page.getByRole("button", { name: "I've saved them — continue" }).click();
  await expect(page).toHaveURL(/\/admin/);
});

const ADMIN_PAGES = ["/admin", "/admin/users", "/admin/moderation", "/admin/challenges", "/admin/usage", "/admin/projects", "/admin/ai-providers", "/admin/plans", "/admin/security", "/admin/system"];

for (const path of ADMIN_PAGES) {
  test(`${path} renders`, async () => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.locator("h1").first()).toBeVisible();
    await expect(page.getByText("Something went wrong")).toHaveCount(0);
    expect(errors).toEqual([]);
    page.removeAllListeners("pageerror");
  });
}

test("users list → user detail → plan change is audited", async () => {
  await page.goto("/admin/users");
  await page.getByRole("link", { name: /Bob Tester|bob@e2e/ }).first().click();
  await expect(page).toHaveURL(/\/admin\/users\/[0-9a-f-]{36}/);
  await expect(page.getByText("Active sessions")).toBeVisible();
  await page.getByLabel("Plan").selectOption("pro");
  await expect(page.getByText("Plan updated", { exact: false })).toBeVisible();
  await page.getByLabel("Plan").selectOption("free");
  await expect(page.getByText("Plan updated", { exact: false }).first()).toBeVisible();

  await page.goto("/admin/system");
  await expect(page.getByText(/plan/i).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: /user\.plan_changed|plan/i }).first()).toBeVisible();
});

test("the security page lists admins with 2FA and the readiness checklist", async () => {
  await page.goto("/admin/security");
  await expect(page.getByText("admin@e2e.example.com").first()).toBeVisible();
  await expect(page.getByText("APP_SECRET set")).toBeVisible();
});

test("moderation: a reported post can be hidden from everyone, then restored", async ({ browser }) => {
  // Alice shares an item; Bob reports it.
  const alice = await browser.newContext({ storageState: stateFile("a") });
  const ap = await alice.newPage();
  await ap.goto(`/dashboard/library?q=${encodeURIComponent(SEED_ASSETS.moderationVisual)}`);
  await ap.getByRole("link", { name: SEED_ASSETS.moderationVisual }).first().click();
  await expect(ap.getByRole("heading", { name: SEED_ASSETS.moderationVisual }).first()).toBeVisible();
  await ap.getByRole("button", { name: "Share to community" }).click();
  await ap.getByRole("dialog").getByRole("button", { name: "Publish" }).click();
  await ap.getByRole("button", { name: "View post" }).click();
  await ap.waitForURL((u) => /^\/community\/posts\//.test(u.pathname));
  const postUrl = ap.url();
  await alice.close();

  const bob = await browser.newContext({ storageState: stateFile("b") });
  const bp = await bob.newPage();
  await bp.goto(postUrl);
  await bp.getByRole("button", { name: "Report", exact: true }).click();
  await bp.getByRole("dialog").getByLabel("Reason").selectOption("spam");
  await bp.getByRole("dialog").getByLabel("Details").fill("Looks like an advert.");
  await bp.getByRole("dialog").getByRole("button", { name: "Send report" }).click();
  await expect(bp.getByText("Thanks — the moderators will review it.")).toBeVisible();
  await bob.close();

  // The admin hides it (a critical action — the fresh 2FA from enrolment covers the step-up).
  await page.goto("/admin/moderation");
  const report = page.locator("li").filter({ hasText: SEED_ASSETS.moderationVisual }).first();
  await expect(report.getByText("Looks like an advert.")).toBeVisible();
  await report.getByRole("button", { name: "Hide" }).click();
  await expect(page.getByText("Content hidden")).toBeVisible();

  const visitor = await browser.newPage();
  await visitor.goto(postUrl);
  await expect(visitor.getByRole("heading", { name: "This page drifted off the canvas." })).toBeVisible();

  // Restore from the hidden list; the post is public again and the decision is audited.
  await page.reload();
  await page.locator("li").filter({ hasText: SEED_ASSETS.moderationVisual }).getByRole("button", { name: "Restore" }).click();
  await expect(page.getByText("Content restored")).toBeVisible();
  await visitor.goto(postUrl);
  await expect(visitor.getByRole("heading", { name: SEED_ASSETS.moderationVisual, level: 1 })).toBeVisible();
  await visitor.close();

  await page.goto("/admin/system");
  await expect(page.getByRole("cell", { name: "community.hide" }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "community.restore" }).first()).toBeVisible();
});

test("an admin creates a challenge; it appears in the community and the audit log", async ({ browser }) => {
  await page.goto("/admin/challenges");
  await page.getByLabel("Title (English)").fill("E2E neon nights");
  await page.getByLabel("Title (Turkish)").fill("E2E neon geceler");
  await page.getByLabel("Brief (English)").fill("Light up a city at night with your product.");
  await page.getByLabel("Brief (Turkish)").fill("Ürününle geceleri bir şehri aydınlat.");
  await page.getByLabel("Format").selectOption("scene_3d");
  await page.getByLabel("Length (days)").fill("5");
  await page.getByRole("button", { name: "Create challenge" }).click();
  await expect(page.getByText("Challenge created")).toBeVisible();
  await expect(page.getByRole("link", { name: "E2E neon nights" })).toBeVisible();

  const visitor = await browser.newPage();
  await visitor.goto("/community/challenges");
  await expect(visitor.getByRole("link", { name: "E2E neon nights" })).toBeVisible();
  await visitor.close();

  await page.goto("/admin/system");
  await expect(page.getByRole("cell", { name: "challenge.create" }).first()).toBeVisible();

  // Deleting is a critical action (step-up within 15 minutes of the second factor — enrolment counts).
  await page.goto("/admin/challenges");
  await page.getByRole("button", { name: "Delete E2E neon nights" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Challenge deleted")).toBeVisible();
  await expect(page.getByRole("link", { name: "E2E neon nights" })).toHaveCount(0);
});
