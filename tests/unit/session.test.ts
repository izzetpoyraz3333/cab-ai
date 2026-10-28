import { describe, expect, it, vi } from "vitest";

// session.ts imports Next and database modules; only the pure helper is under test here.
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/db", () => ({ asService: vi.fn(), asUser: vi.fn() }));

const { ADMIN_STEP_UP_SECONDS, isFreshMfa } = await import("@/lib/auth/session");

describe("admin step-up window", () => {
  const now = Date.UTC(2026, 9, 28, 12, 0, 0);
  const secondsAgo = (s: number) => now / 1000 - s;

  it("accepts a second-factor check within 15 minutes", () => {
    expect(ADMIN_STEP_UP_SECONDS).toBe(900);
    expect(isFreshMfa({ lastMfaAt: secondsAgo(60) }, now)).toBe(true);
    expect(isFreshMfa({ lastMfaAt: secondsAgo(900) }, now)).toBe(true);
  });

  it("rejects stale or missing checks", () => {
    expect(isFreshMfa({ lastMfaAt: secondsAgo(901) }, now)).toBe(false);
    expect(isFreshMfa({ lastMfaAt: null }, now)).toBe(false);
  });
});
