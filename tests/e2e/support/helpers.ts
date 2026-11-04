import { createHmac } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { E2E_USERS, SEED_ASSETS } from "./users.mjs";

export { E2E_USERS, SEED_ASSETS };
export type E2EUser = (typeof E2E_USERS)[keyof typeof E2E_USERS];

/** Saved sign-in state per seeded account (written by auth.setup.ts). */
export const stateFile = (key: "a" | "b" | "visitor") => `.data/e2e-state/${key}.json`;

/** Generous timeout for anything that waits on the live AI provider. */
export const AI_TIMEOUT = 150_000;

/** Wait until the URL *path* matches — a `?next=/dashboard` query must not count as arriving. */
export async function expectPath(page: Page, path: RegExp, timeout = 15_000) {
  await page.waitForURL((url) => path.test(url.pathname), { timeout });
}

export async function signIn(page: Page, user: E2EUser, { expectUrl = /^\/dashboard/ }: { expectUrl?: RegExp } = {}) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expectPath(page, expectUrl);
}

// ---- RFC 6238 TOTP, so tests can act as an authenticator app.
function base32Decode(input: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of input.replace(/[\s=]/g, "").toUpperCase()) {
    value = (value << 5) | alphabet.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function totp(secret: string, offsetSteps = 0) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + offsetSteps));
  const mac = createHmac("sha1", base32Decode(secret)).update(msg).digest();
  const o = mac[mac.length - 1] & 0x0f;
  const code = ((mac[o] & 0x7f) << 24) | (mac[o + 1] << 16) | (mac[o + 2] << 8) | mac[o + 3];
  return String(code % 1_000_000).padStart(6, "0");
}

/** Codes can't be reused (replay protection): wait for the next 30-second step. */
export async function nextTotp(secret: string, used: Set<string>) {
  for (;;) {
    const code = totp(secret);
    if (!used.has(code)) {
      used.add(code);
      return code;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
}

/** Enrol 2FA on the /mfa page by reading the manual key, like a user typing it into an app. */
export async function enrollTotp(page: Page, used: Set<string>) {
  // /mfa offers a choice of method; pick the authenticator app.
  await page.getByRole("button", { name: /Authenticator app/ }).click();
  const secret = (await page.locator("code").first().innerText()).trim();
  expect(secret).toMatch(/^[A-Z2-7]{16,}$/);
  await page.getByLabel("6-digit code").fill(await nextTotp(secret, used));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByText("Save your recovery codes")).toBeVisible();
  const recoveryCodes = (await page.locator("ul li").allInnerTexts()).map((c) => c.trim()).filter((c) => /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(c));
  expect(recoveryCodes).toHaveLength(10);
  return { secret, recoveryCodes };
}
