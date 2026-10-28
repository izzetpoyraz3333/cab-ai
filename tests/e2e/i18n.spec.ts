import { expect, test } from "@playwright/test";

test.describe("Turkish browser", () => {
  test.use({ locale: "tr-TR", extraHTTPHeaders: { "Accept-Language": "tr-TR,tr;q=0.9" } });

  test("gets the Turkish site on the same URL", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "tr");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Yapay zekâ ile güçlenir.");
    await expect(page.getByRole("link", { name: "Üretmeye başla" }).first()).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  });

  test("validation messages are translated", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Giriş yap" }).click();
    await expect(page.getByText("E-posta adresinizi girin.")).toBeVisible();
    await expect(page.getByText("Şifrenizi girin.")).toBeVisible();
  });

  test("the 404 page is translated", async ({ page }) => {
    const response = await page.goto("/bu-sayfa-yok");
    expect(response?.status()).toBe(404);
    await expect(page.getByText("Bu sayfa tuvalden kaymış.")).toBeVisible();
  });
});

test("a /tr prefix switches language, remembers it and redirects to the clean URL", async ({ page, context }) => {
  await page.goto("/tr/pricing");
  await expect(page).toHaveURL(/\/pricing$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kredilerle ölçülen basit planlar.");
  const cookies = await context.cookies();
  expect(cookies.find((c) => c.name === "vyra_locale")?.value).toBe("tr");

  // Remembered on the next visit even without the prefix.
  await page.goto("/features");
  await expect(page.locator("html")).toHaveAttribute("lang", "tr");
});

test("the language switcher changes the whole page", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByRole("button", { name: /change language/i }).first().click();
  await page.getByRole("menuitem", { name: /Türkçe/ }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "tr");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Fikirleriniz.");

  await page.getByRole("button", { name: /dili değiştir/i }).first().click();
  await page.getByRole("menuitem", { name: /English/ }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});
