import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { stateFile } from "./support/helpers";

/*
 * Automated accessibility audit (axe-core, WCAG 2.1 A/AA rules) of the main public and
 * signed-in pages. Serious and critical violations fail the test, with the rule and the
 * offending elements in the message.
 */

async function audit(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    // The WebGL canvas and the Turnstile iframe are third-party/visual surfaces.
    .exclude("canvas")
    .exclude("iframe")
    // The palette tool's contrast samples deliberately show failing colour pairs.
    .exclude("[data-contrast-sample]")
    .analyze();
  const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  const report = bad.map((v) => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.slice(0, 5).map((n) => n.target.join(" ")).join("\n  ")}`).join("\n");
  expect(bad, `${path}\n${report}`).toEqual([]);
}

test.describe("public pages", () => {
  test.use({ storageState: stateFile("visitor") });
  for (const path of ["/", "/features", "/pricing", "/community", "/community/prompts", "/community/challenges", "/built", "/status", "/community/search", "/login", "/register", "/tr"]) {
    test(`${path} has no serious accessibility violations`, async ({ page }) => audit(page, path));
  }
});

test.describe("signed-in pages", () => {
  test.use({ storageState: stateFile("a") });
  for (const path of ["/dashboard", "/dashboard/create", "/dashboard/library", "/dashboard/3d-lab", "/dashboard/brand/new", "/dashboard/calendar", "/dashboard/settings/privacy", "/dashboard/designer", "/dashboard/campaigns/board", "/dashboard/tools/palette", "/dashboard/stats"]) {
    test(`${path} has no serious accessibility violations`, async ({ page }) => audit(page, path));
  }
});
