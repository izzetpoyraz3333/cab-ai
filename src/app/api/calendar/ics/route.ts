import { connection, NextResponse } from "next/server";
import { contextOf, getSessionUser } from "@/lib/auth/session";
import { asUser, many } from "@/lib/db";
import { publicEnv } from "@/lib/env/public";
import { buildIcs, type IcsEntry } from "@/lib/ics";

/** Download the signed-in user's content calendar as an .ics file (read under RLS). */
export async function GET() {
  await connection();
  const user = await getSessionUser();
  if (!user || user.mfaPending) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const entries = await asUser(contextOf(user), (tx) =>
    many<IcsEntry>(
      tx,
      "select id, scheduled_on::text as scheduled_on, title, platform, notes, status from public.calendar_entries where user_id = $1 order by scheduled_on limit 2000",
      [user.id],
    ),
  );
  const body = buildIcs(entries, { calendarName: "Cab Ai content calendar", host: new URL(publicEnv.siteUrl).host });
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="cab-content-calendar.ics"',
      "Cache-Control": "private, no-store",
    },
  });
}
