import { expect, test } from "@playwright/test";

test.describe("marketing site", () => {
  test("landing page loads with primary calls to action", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Amplified by AI");
    await expect(page.getByRole("link", { name: /start creating/i }).first()).toHaveAttribute("href", "/register");
    await expect(page.getByText("Illustrative preview of the Campaign Studio interface.")).toBeVisible();
  });

  test("pricing does not pretend paid plans are on sale", async ({ page }) => {
    await page.goto("/pricing");
    await expect(page.getByText(/paid plans are not on sale yet/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /join the waitlist/i })).toHaveCount(2);
  });

  test("unknown routes render the designed 404", async ({ page }) => {
    const response = await page.goto("/definitely-not-a-page");
    expect(response?.status()).toBe(404);
    await expect(page.getByText("This page drifted off the canvas.")).toBeVisible();
  });
});

test.describe("authentication forms", () => {
  test("registration validates input before submitting", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Name").fill("Ada");
    await page.getByLabel("Email").fill("not-an-email");
    await page.getByLabel("Password", { exact: true }).fill("short");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Enter a valid email address.")).toBeVisible();
    await expect(page.getByText("Use at least 8 characters.")).toBeVisible();
    // The typed email survives the post-action form reset.
    await expect(page.getByLabel("Email")).toHaveValue("not-an-email");
  });

  test("login requires both fields", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Enter your email address.")).toBeVisible();
    await expect(page.getByText("Enter your password.")).toBeVisible();
  });
});

test.describe("access control (anonymous)", () => {
  test("protected pages redirect to login and keep the destination", async ({ page }) => {
    await page.goto("/dashboard/library");
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard%2Flibrary/);
  });

  test("admin routes are not reachable without a session", async ({ page }) => {
    await page.goto("/admin/users");
    await expect(page).toHaveURL(/\/login/);
  });

  test("an open-redirect payload in ?next is neutralised", async ({ page }) => {
    await page.goto("/login?next=//evil.example");
    await expect(page.locator('input[name="next"]')).toHaveValue("/dashboard");
  });

  test("AI endpoints reject unauthenticated requests", async ({ request }) => {
    for (const path of ["/api/generate/campaign", "/api/generate/visual-prompt", "/api/assistant"]) {
      const res = await request.post(path, { data: {} });
      expect(res.status()).toBe(401);
      expect((await res.json()).error.code).toBe("unauthorized");
    }
  });
});
