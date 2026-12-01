import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { stateFile } from "./support/helpers";

/* Profile photos and brand logos: upload, re-encode, serve, privacy, removal. */

test.describe.configure({ mode: "serial" });

const png = () => sharp({ create: { width: 900, height: 600, channels: 3, background: { r: 30, g: 160, b: 120 } } }).png().toBuffer();

async function chooseFile(page: Page, name: string, mimeType: string, buffer: Buffer) {
  // The upload starts from React's change handler: wait until the page is hydrated and idle,
  // or (under load) the file is set before the handler exists and nothing is sent.
  await page.waitForLoadState("networkidle");
  await page.locator('input[type="file"]').setInputFiles({ name, mimeType, buffer });
}

let avatarUrl = "";
let logoUrl = "";

test("profile photo: upload, served as WebP, shown publicly", async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: stateFile("a") });
  const page = await ctx.newPage();
  await page.goto("/dashboard/settings/profile");
  await chooseFile(page, "me.png", "image/png", await png());
  // Re-encoding with sharp can take a few seconds when the whole suite runs in parallel.
  await expect(page.getByText("Image saved")).toBeVisible({ timeout: 20_000 });
  const img = page.getByRole("img", { name: "Profile photo" });
  avatarUrl = (await img.getAttribute("src")) ?? "";
  expect(avatarUrl).toMatch(/^\/media\/avatars\/[0-9a-f]{32}\.webp$/);
  const username = await page.getByLabel("Username").inputValue();
  await ctx.close();

  // Anyone can load it; it is a real WebP that can't be sniffed into anything else.
  const anon = await browser.newContext();
  const res = await anon.request.get(avatarUrl);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/webp");
  expect(res.headers()["x-content-type-options"]).toBe("nosniff");
  expect((await res.body()).subarray(8, 12).toString("ascii")).toBe("WEBP");
  const profile = await anon.newPage();
  await profile.goto(`/u/${username}`);
  await expect(profile.locator(`img[src="${avatarUrl}"]`).first()).toBeAttached();
  await anon.close();
});

test("non-images and cross-site uploads are refused", async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: stateFile("a") });
  const page = await ctx.newPage();
  await page.goto("/dashboard/settings/profile");
  await chooseFile(page, "evil.png", "image/png", Buffer.from("<html><script>alert(1)</script></html>"));
  // The server decodes the file before refusing it, which can be slow while the suite runs in parallel.
  await expect(page.getByText("That file isn't a supported image")).toBeVisible({ timeout: 20_000 });
  // The previous photo is untouched.
  await expect(page.getByRole("img", { name: "Profile photo" })).toHaveAttribute("src", avatarUrl);

  const res = await ctx.request.post("/api/uploads/avatar", { headers: { origin: "https://evil.example" }, multipart: { file: { name: "x.png", mimeType: "image/png", buffer: await png() } } });
  expect(res.status()).toBe(403);
  await ctx.close();
});

test("profile photo can be removed", async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: stateFile("a") });
  const page = await ctx.newPage();
  await page.goto("/dashboard/settings/profile");
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("Image removed")).toBeVisible();
  await expect(page.getByRole("img", { name: "Profile photo" })).toHaveCount(0);
  expect((await ctx.request.get(avatarUrl)).status()).toBe(404);
  await ctx.close();
});

test("brand logo: only the owner can see it", async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: stateFile("a") });
  const page = await ctx.newPage();
  await page.goto("/dashboard/brand/new");
  await page.getByLabel("Brand name").fill(`Logo brand ${Date.now()}`);
  await page.getByRole("button", { name: "Create brand" }).click();
  await page.waitForURL((u) => /^\/dashboard\/brand\/[0-9a-f-]{36}$/.test(u.pathname));
  await chooseFile(page, "logo.png", "image/png", await png());
  await expect(page.getByText("Image saved")).toBeVisible();
  logoUrl = (await page.getByRole("img", { name: "Brand logo" }).getAttribute("src")) ?? "";
  expect(logoUrl).toMatch(/^\/media\/logos\/[0-9a-f]{32}\.webp$/);
  expect((await ctx.request.get(logoUrl)).status()).toBe(200);
  await page.reload();
  await expect(page.getByRole("img", { name: "Brand logo" })).toHaveAttribute("src", logoUrl);
  await ctx.close();

  const bob = await browser.newContext({ storageState: stateFile("b") });
  expect((await bob.request.get(logoUrl)).status()).toBe(404);
  await bob.close();
  const anon = await browser.newContext();
  expect((await anon.request.get(logoUrl)).status()).toBe(404);
  await anon.close();
});

test("someone else's brand can't receive a logo", async ({ browser }) => {
  const a = await browser.newContext({ storageState: stateFile("a") });
  const ap = await a.newPage();
  await ap.goto("/dashboard/brand/new");
  await ap.getByLabel("Brand name").fill(`Private brand ${Date.now()}`);
  await ap.getByRole("button", { name: "Create brand" }).click();
  await ap.waitForURL((u) => /^\/dashboard\/brand\/[0-9a-f-]{36}$/.test(u.pathname));
  const brandId = new URL(ap.url()).pathname.split("/").pop();
  await a.close();

  const bob = await browser.newContext({ storageState: stateFile("b") });
  const res = await bob.request.post(`/api/uploads/brand-logo?brand=${brandId}`, {
    headers: { origin: "http://localhost:3200" },
    multipart: { file: { name: "x.png", mimeType: "image/png", buffer: await png() } },
  });
  expect(res.status()).toBe(404);
  await bob.close();
});
