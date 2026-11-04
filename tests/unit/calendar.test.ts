import { describe, expect, it, vi } from "vitest";
import { findPhrases } from "@/lib/validation/brand-check";

vi.mock("@/lib/auth/session", () => ({}));
vi.mock("@/lib/db", () => ({}));
const { monthGrid, parseMonth } = await import("@/lib/data/calendar");

describe("calendar month grid", () => {
  it("is Monday-first and covers the whole month", () => {
    const weeks = monthGrid(2026, 11); // 1 Nov 2026 is a Sunday
    expect(weeks[0][0]).toBe("2026-10-26");
    expect(weeks[0][6]).toBe("2026-11-01");
    expect(weeks.flat()).toContain("2026-11-30");
    for (const w of weeks) expect(w).toHaveLength(7);
  });

  it("uses 5 or 6 weeks as needed and handles leap years", () => {
    expect(monthGrid(2026, 2)).toHaveLength(4 + 1); // Feb 2026 starts on Sunday → 5 rows
    expect(monthGrid(2028, 2).flat()).toContain("2028-02-29");
    expect(monthGrid(2026, 8)).toHaveLength(6); // Aug 2026 starts on Saturday
  });

  it("parses YYYY-MM and falls back for anything else", () => {
    const now = new Date(Date.UTC(2026, 9, 31));
    expect(parseMonth("2027-03", now)).toEqual({ year: 2027, month: 3 });
    for (const bad of ["2027-13", "27-03", "2027-3", "1999-12", "' or 1=1", undefined]) expect(parseMonth(bad, now)).toEqual({ year: 2026, month: 10 });
  });
});

describe("brand phrase scan", () => {
  it("finds whole phrases regardless of case, accents and Turkish i/İ", () => {
    expect(findPhrases("En UCUZ fiyat garantisi!", ["en ucuz", "garanti"])).toEqual(["en ucuz"]);
    expect(findPhrases("İNANILMAZ indirim", ["inanılmaz"])).toEqual(["inanılmaz"]);
    expect(findPhrases("Café crème", ["cafe creme"])).toEqual(["cafe creme"]);
  });

  it("doesn't match inside other words or empty phrases", () => {
    expect(findPhrases("cheapest prices", ["cheap"])).toEqual([]);
    expect(findPhrases("anything", ["", "  "])).toEqual([]);
  });
});
