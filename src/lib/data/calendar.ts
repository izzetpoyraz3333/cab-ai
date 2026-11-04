import "server-only";
import { withUser } from "@/lib/auth/session";
import { many } from "@/lib/db";

export type CalendarEntry = {
  id: string;
  scheduled_on: string;
  platform: string;
  title: string;
  notes: string | null;
  status: "planned" | "ready" | "published";
  asset_id: string | null;
  asset_title: string | null;
  asset_type: string | null;
};

/** Parse `YYYY-MM`; anything else falls back to the given default month. */
export function parseMonth(value: unknown, fallback: Date): { year: number; month: number } {
  const m = typeof value === "string" ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value) : null;
  if (m && Number(m[1]) >= 2000 && Number(m[1]) <= 2100) return { year: Number(m[1]), month: Number(m[2]) };
  return { year: fallback.getUTCFullYear(), month: fallback.getUTCMonth() + 1 };
}

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** Monday-first grid of 5–6 weeks covering the month; each cell is an ISO date. */
export function monthGrid(year: number, month: number): string[][] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(Date.UTC(year, month - 1, 1 - offset));
  const weeks: string[][] = [];
  for (let w = 0; w < 6; w++) {
    const week = Array.from({ length: 7 }, (_, d) => {
      const day = new Date(start);
      day.setUTCDate(start.getUTCDate() + w * 7 + d);
      return iso(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate());
    });
    if (w >= 4 && !week.some((d) => d.startsWith(iso(year, month, 1).slice(0, 7)))) break;
    weeks.push(week);
  }
  return weeks;
}

export async function listCalendar(from: string, to: string): Promise<CalendarEntry[]> {
  return withUser((tx, user) =>
    many<CalendarEntry>(
      tx,
      `select e.id, to_char(e.scheduled_on, 'YYYY-MM-DD') as scheduled_on, e.platform, e.title, e.notes, e.status, e.asset_id,
              a.title as asset_title, a.asset_type
         from public.calendar_entries e
         left join public.generated_assets a on a.id = e.asset_id
        where e.user_id = $1 and e.scheduled_on between $2::date and $3::date
        order by e.scheduled_on, e.created_at`,
      [user.id, from, to],
    ),
  );
}

/** Recent library items to link from the "add to calendar" dialog. */
export async function listSchedulableAssets() {
  return withUser((tx, user) =>
    many<{ id: string; title: string; asset_type: string }>(
      tx,
      "select id, title, asset_type from public.generated_assets where user_id = $1 order by created_at desc limit 50",
      [user.id],
    ),
  );
}
