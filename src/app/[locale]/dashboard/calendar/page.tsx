import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CalendarPlus, ChevronLeft, ChevronRight } from "lucide-react";
import { AddEntryButton, EntryChip, NewEntryButton } from "@/components/calendar/calendar-dialogs";
import { PageHeader } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/surfaces";
import { fmt } from "@/i18n";
import { intlLocale } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { listCalendar, listSchedulableAssets, monthGrid, parseMonth } from "@/lib/data/calendar";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t.calendar.metaTitle };
}

export default async function CalendarPage(props: PageProps<"/[locale]/dashboard/calendar">) {
  const { t } = await getT();
  return (
    <>
      <PageHeader
        title={t.calendar.title}
        description={t.calendar.description}
        actions={
          <Button asChild variant="secondary">
            {/* A plain download link: the browser saves the .ics, which calendar apps import. */}
            <a href="/api/calendar/ics" download>
              <CalendarPlus /> {t.calendar.exportIcs}
            </a>
          </Button>
        }
      />
      <Suspense fallback={<Skeleton className="h-[640px] rounded-xl" />}>
        <Month searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

const ym = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;

async function Month({ searchParams }: Pick<PageProps<"/[locale]/dashboard/calendar">, "searchParams">) {
  await connection();
  const { month: raw } = await searchParams;
  const now = new Date();
  const { year, month } = parseMonth(raw, now);
  const weeks = monthGrid(year, month);
  const [entries, assets, { t, locale }] = await Promise.all([listCalendar(weeks[0][0], weeks.at(-1)![6]), listSchedulableAssets(), getT()]);
  const c = t.calendar;
  const byDay = new Map<string, typeof entries>();
  for (const e of entries) byDay.set(e.scheduled_on, [...(byDay.get(e.scheduled_on) ?? []), e]);
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const prev = month === 1 ? ym(year - 1, 12) : ym(year, month - 1);
  const next = month === 12 ? ym(year + 1, 1) : ym(year, month + 1);
  const monthName = new Intl.DateTimeFormat(intlLocale[locale], { month: "long", year: "numeric", timeZone: "UTC" }).format(Date.UTC(year, month - 1, 1));
  const weekdays = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(intlLocale[locale], { weekday: "short", timeZone: "UTC" }).format(Date.UTC(2024, 0, 1 + i)));
  const inMonth = (d: string) => d.startsWith(ym(year, month));
  const counts = { planned: 0, ready: 0, published: 0 };
  for (const e of entries) if (inMonth(e.scheduled_on)) counts[e.status]++;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Button asChild size="icon-sm" variant="secondary">
            <Link href={`/dashboard/calendar?month=${prev}`} aria-label={c.previous}>
              <ChevronLeft />
            </Link>
          </Button>
          <Button asChild size="icon-sm" variant="secondary">
            <Link href={`/dashboard/calendar?month=${next}`} aria-label={c.next}>
              <ChevronRight />
            </Link>
          </Button>
        </div>
        <h2 className="text-lg font-semibold capitalize">{monthName}</h2>
        <Link href="/dashboard/calendar" className="text-xs text-accent-text hover:underline">
          {c.today}
        </Link>
        <p className="text-xs text-subtle">{fmt(c.summary, counts)}</p>
        <div className="ml-auto">
          <NewEntryButton day={inMonth(today) ? today : `${ym(year, month)}-01`} assets={assets} />
        </div>
      </div>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[720px] table-fixed border-collapse text-sm">
          <caption className="sr-only">{monthName}</caption>
          <thead>
            <tr>
              {weekdays.map((d) => (
                <th key={d} scope="col" className="border-b border-border bg-surface px-2 py-2 text-left text-xs font-medium text-subtle">
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week[0]}>
                {week.map((day) => {
                  const items = byDay.get(day) ?? [];
                  return (
                    <td key={day} className={cn("group h-28 border-b border-r border-border p-1.5 align-top last:border-r-0", !inMonth(day) && "bg-bg-subtle/60")}>
                      <div className="mb-1 flex items-center justify-between">
                        <span
                          className={cn("grid size-6 place-items-center rounded-full text-xs", day === today ? "bg-accent text-white" : inMonth(day) ? "text-muted" : "text-subtle")}
                          aria-label={day}
                        >
                          {Number(day.slice(8))}
                        </span>
                        <AddEntryButton day={day} assets={assets} label={fmt(c.addOn, { date: day })} />
                      </div>
                      <ul className="space-y-1">
                        {items.slice(0, 4).map((e) => (
                          <li key={e.id}>
                            <EntryChip entry={e} assets={assets} />
                          </li>
                        ))}
                        {items.length > 4 && <li className="px-1 text-[11px] text-subtle">{fmt(c.more, { n: items.length - 4 })}</li>}
                      </ul>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
