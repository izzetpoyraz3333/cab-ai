import { describe, expect, it } from "vitest";
import { buildIcs, escapeIcs, foldIcsLine } from "@/lib/ics";

describe("iCalendar export", () => {
  const ics = buildIcs(
    [
      { id: "a1", scheduled_on: "2026-11-30", title: "Launch post, part 1; teaser", platform: "instagram", notes: "Line one\nLine two", status: "planned" },
      { id: "b2", scheduled_on: "2026-12-31", title: "Year end", platform: "linkedin", notes: null, status: "published" },
    ],
    { calendarName: "VYRA", host: "vyra.example", now: new Date("2026-11-08T10:00:00Z") },
  );

  it("writes all-day events with escaped text and CRLF line endings", () => {
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261130\r\nDTEND;VALUE=DATE:20261201");
    expect(ics).toContain("DTEND;VALUE=DATE:20270101"); // year rollover
    expect(ics).toContain("SUMMARY:[instagram] Launch post\\, part 1\\; teaser");
    expect(ics).toContain("DESCRIPTION:Line one\\nLine two");
    expect(ics).toContain("UID:a1@vyra.example");
    expect(ics).toContain("STATUS:CONFIRMED");
    expect(ics).toContain("DTSTAMP:20261108T100000Z");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("escapes and folds per RFC 5545 without splitting characters", () => {
    expect(escapeIcs("a\\b;c,d")).toBe("a\\\\b\\;c\\,d");
    const long = `SUMMARY:${"ğ".repeat(60)}`;
    const folded = foldIcsLine(long);
    for (const line of folded.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    expect(folded.split("\r\n").map((l, i) => (i ? l.slice(1) : l)).join("")).toBe(long);
  });
});
