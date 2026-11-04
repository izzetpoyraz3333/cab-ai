import { expect, test } from "@playwright/test";
import { stateFile } from "./support/helpers";

/* One account can never see or change another's data; plan limits and roles hold. */

test("users cannot open each other's projects or brands", async ({ browser }) => {
  const a = await browser.newContext({ storageState: stateFile("a") });
  const pageA = await a.newPage();
  const projectTitle = `Private ${Date.now()}`;
  await pageA.goto("/dashboard/projects?new=1");
  await pageA.getByLabel("Title").fill(projectTitle);
  await pageA.getByRole("button", { name: "Create project" }).click();
  await expect(pageA).toHaveURL(/\/dashboard\/projects\/[0-9a-f-]{36}$/);
  const projectUrl = pageA.url();

  const brandName = `Secret ${Date.now()}`;
  await pageA.goto("/dashboard/brand/new");
  await pageA.getByLabel("Brand name").fill(brandName);
  await pageA.getByRole("button", { name: "Create brand" }).click();
  await expect(pageA).toHaveURL(/\/dashboard\/brand\/[0-9a-f-]{36}/, { timeout: 15_000 });
  const brandUrl = pageA.url().split("?")[0];

  // Streaming pages can't change the HTTP status after the shell is sent, so check what B
  // actually receives: the not-found screen, and none of A's data anywhere in the HTML.
  const b = await browser.newContext({ storageState: stateFile("b") });
  const pageB = await b.newPage();
  for (const [url, secret] of [
    [projectUrl, projectTitle],
    [brandUrl, brandName],
  ]) {
    await pageB.goto(url);
    await expect(pageB.getByRole("heading", { name: "This page drifted off the canvas." })).toBeVisible();
    expect(await pageB.content()).not.toContain(secret);
    const raw = await b.request.get(url);
    expect(await raw.text()).not.toContain(secret);
  }
  await pageB.goto("/dashboard/projects");
  await expect(pageB.getByText(projectTitle)).toHaveCount(0);
  await a.close();
  await b.close();
});

test("the API refuses another user's brand as generation context", async ({ browser }) => {
  const a = await browser.newContext({ storageState: stateFile("a") });
  const pageA = await a.newPage();
  await pageA.goto("/dashboard/brand/new");
  await pageA.getByLabel("Brand name").fill(`Owned ${Date.now()}`);
  await pageA.getByRole("button", { name: "Create brand" }).click();
  await expect(pageA).toHaveURL(/\/dashboard\/brand\/[0-9a-f-]{36}/);
  const brandId = /brand\/([0-9a-f-]{36})/.exec(pageA.url())![1];

  const b = await browser.newContext({ storageState: stateFile("b") });
  const res = await b.request.post("/api/generate/visual-prompt", {
    headers: { origin: "http://localhost:3200", "idempotency-key": `iso-${Date.now()}` },
    data: { description: "A test image that should never be generated", style: "Photorealistic", aspectRatio: "1:1", brandId },
  });
  expect(res.status()).toBe(404);
  await a.close();
  await b.close();
});

test("free plan: a second brand is refused", async ({ browser }) => {
  const b = await browser.newContext({ storageState: stateFile("b") });
  const page = await b.newPage();
  for (const n of [1, 2]) {
    await page.goto("/dashboard/brand/new");
    await page.getByLabel("Brand name").fill(`Bob brand ${n} ${Date.now()}`);
    await page.getByRole("button", { name: "Create brand" }).click();
    if (n === 1) await expect(page).toHaveURL(/\/dashboard\/brand\/[0-9a-f-]{36}/);
  }
  await expect(page.getByText(/plan allows|limit/i).first()).toBeVisible();
  await b.close();
});

test("ordinary users are kept out of admin", async ({ browser }) => {
  const b = await browser.newContext({ storageState: stateFile("b") });
  const page = await b.newPage();
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/forbidden$/);
  await page.goto("/admin/users");
  await expect(page).toHaveURL(/\/forbidden$/);
  await b.close();
});
