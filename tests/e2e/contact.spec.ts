import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { OUTBOX } from "./support/mail";

/* The contact form saves the message and emails it to the site inbox shown on the page. */

test.use({ storageState: { cookies: [], origins: [] }, extraHTTPHeaders: { "x-forwarded-for": "203.0.113.77" } });

const INBOX = "izzetpoyraz3333@gmail.com";

test("a contact message reaches the site inbox, and the address is shown on the page", async ({ page }) => {
  await page.goto("/contact");
  await expect(page.getByRole("link", { name: INBOX })).toHaveAttribute("href", `mailto:${INBOX}`);

  const marker = `e2e-contact-${Date.now()}`;
  await page.getByLabel("Name").fill("Contact Tester");
  await page.getByLabel("Email").fill("visitor@e2e.example.com");
  await page.getByLabel("Message").fill(`Hello team, this is ${marker}.`);
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText(/your message has been received/)).toBeVisible();

  // Sent after the response: poll the outbox for it.
  await expect
    .poll(
      async () => {
        for (const f of await readdir(OUTBOX).catch(() => [] as string[])) {
          const mail = JSON.parse(await readFile(join(OUTBOX, f), "utf8")) as { to: string; subject: string; text: string };
          if (mail.text.includes(marker)) return `${mail.to} | ${mail.subject}`;
        }
        return null;
      },
      { timeout: 15_000 },
    )
    .toBe(`${INBOX} | [Cab Ai contact · general] Contact Tester`);
});

test("the home page no longer shows a roadmap", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Planned features. Nothing here is available yet.")).toHaveCount(0);
  await page.goto("/about");
  await expect(page.getByText("Planned features. Nothing here is available yet.")).toHaveCount(0);
});
