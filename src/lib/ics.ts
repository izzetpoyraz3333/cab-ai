/*
 * iCalendar (RFC 5545) export of content-calendar entries as all-day events, importable into
 * Google Calendar, Apple Calendar and Outlook. Pure function so it can be unit-tested.
 */

export type IcsEntry = { id: string; scheduled_on: string; title: string; platform: string; notes: string | null; status: string };

/** Escape TEXT values: backslash, semicolon, comma and newlines. */
export function escapeIcs(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Fold lines longer than 75 octets (continuation lines start with a space). */
export function foldIcsLine(line: string) {
  const bytes = Buffer.from(line, "utf8");
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let start = 0;
  let limit = 75;
  while (start < bytes.length) {
    let end = Math.min(start + limit, bytes.length);
    // Never split a multi-byte UTF-8 character.
    while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end--;
    parts.push(bytes.subarray(start, end).toString("utf8"));
    start = end;
    limit = 74; // the leading space counts
  }
  return parts.join("\r\n ");
}

const day = (iso: string) => iso.slice(0, 10).replace(/-/g, "");
function nextDay(iso: string) {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

export function buildIcs(entries: IcsEntry[], opts: { calendarName: string; host: string; now?: Date }) {
  const stamp = (opts.now ?? new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//VYRA AI//Content calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcs(opts.calendarName)}`,
  ];
  for (const e of entries) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.id}@${opts.host}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day(e.scheduled_on)}`,
      `DTEND;VALUE=DATE:${nextDay(e.scheduled_on)}`,
      `SUMMARY:${escapeIcs(`[${e.platform}] ${e.title}`)}`,
      ...(e.notes ? [`DESCRIPTION:${escapeIcs(e.notes)}`] : []),
      `CATEGORIES:${escapeIcs(e.platform)}`,
      `STATUS:${e.status === "published" ? "CONFIRMED" : "TENTATIVE"}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}
