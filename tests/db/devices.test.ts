import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

/* New-device sign-in alerts, on the real embedded driver with the mailer stubbed out. */

const dir = mkdtempSync(join(tmpdir(), "vyra-devices-"));
process.env.DATA_DIR = dir;
delete process.env.DATABASE_URL;
const sent = vi.hoisted(() => [] as { to: string; subject: string; text: string }[]);
vi.mock("@/lib/email/mailer", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/email/mailer")>();
  return { ...real, sendMail: async (m: { to: string; subject: string; text: string }) => void sent.push(m) };
});

const { asService } = await import("@/lib/db");
const { describeDevice, networkPrefix, noteSignIn } = await import("@/lib/auth/devices");

afterAll(() => rmSync(dir, { recursive: true, force: true }));
beforeEach(() => void (sent.length = 0));

const CHROME_WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0 Safari/537.36";
const SAFARI_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1";

async function user(email: string, locale = "en") {
  return asService(async (tx) => {
    const r = await tx.query<{ id: string }>(`insert into auth.users (email, raw_user_meta_data) values ($1, $2::jsonb) returning id`, [email, JSON.stringify({ locale })]);
    return r.rows[0].id;
  });
}

describe("device description", () => {
  it("recognises common browsers and systems", () => {
    expect(describeDevice(CHROME_WIN)).toEqual({ browser: "Chrome", os: "Windows" });
    expect(describeDevice(SAFARI_IOS)).toEqual({ browser: "Safari", os: "iOS" });
    expect(describeDevice("Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0")).toEqual({ browser: "Firefox", os: "Linux" });
    expect(describeDevice("")).toEqual({ browser: "Unknown browser", os: "Unknown OS" });
  });

  it("groups addresses by network so a changing IP in the same network isn't 'new'", () => {
    expect(networkPrefix("85.105.12.34")).toBe("85.105.12.0/24");
    expect(networkPrefix("::ffff:85.105.12.99")).toBe("85.105.12.0/24");
    expect(networkPrefix("2a02:4780:1:2::5")).toBe("2a02:4780:1::/48");
    expect(networkPrefix("unknown")).toBe("unknown");
  });
});

describe("sign-in alerts", () => {
  it("doesn't alert on an account's first sign-in or on a known device", async () => {
    const id = await user("first@example.com");
    expect(await noteSignIn(id, "85.105.12.34", CHROME_WIN)).toEqual({ isNew: true, alerted: false });
    expect(await noteSignIn(id, "85.105.12.77", CHROME_WIN)).toEqual({ isNew: false, alerted: false });
    expect(sent).toHaveLength(0);
  }, 60_000);

  it("alerts the owner, in their language, when a new device signs in", async () => {
    const id = await user("owner@example.com", "tr");
    await noteSignIn(id, "85.105.12.34", CHROME_WIN);
    expect(await noteSignIn(id, "31.200.5.6", SAFARI_IOS)).toEqual({ isNew: true, alerted: true });
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("owner@example.com");
    expect(sent[0].subject).toBe("VYRA AI hesabınıza yeni giriş");
    expect(sent[0].text).toContain("Safari · iOS · 31.200.5.0/24");
    expect(sent[0].text).toContain("/dashboard/settings/security");
    // The full IP is never stored or emailed.
    expect(sent[0].text).not.toContain("31.200.5.6");
  });

  it("stores only hashed fingerprints and labels, never raw IPs or user agents", async () => {
    const rows = await asService((tx) => tx.query<{ fingerprint: string; label: string }>("select fingerprint, label from auth.known_devices"));
    for (const r of rows.rows) {
      expect(r.fingerprint).toMatch(/^[0-9a-f]{64}$/);
      expect(r.label).not.toMatch(/Mozilla|\d+\.\d+\.\d+\.[1-9]/);
    }
  });
});
