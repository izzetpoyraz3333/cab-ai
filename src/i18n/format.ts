import { intlLocale, type Locale } from "./config";

/** Replace {name} placeholders. Missing values are left visible so gaps are obvious. */
export function fmt(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in vars ? String(vars[key]) : whole));
}

export function formatDate(value: string | Date, locale: Locale) {
  return new Intl.DateTimeFormat(intlLocale[locale], { dateStyle: "medium" }).format(toDate(value));
}

export function formatDateTime(value: string | Date, locale: Locale) {
  return new Intl.DateTimeFormat(intlLocale[locale], { dateStyle: "medium", timeStyle: "short" }).format(toDate(value));
}

export function formatNumber(value: number, locale: Locale) {
  return new Intl.NumberFormat(intlLocale[locale]).format(value);
}

export function relativeTime(value: string | Date, locale: Locale, now: Date = new Date()) {
  const seconds = Math.round((toDate(value).getTime() - now.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(intlLocale[locale], { numeric: "auto" });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["week", 604_800],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return rtf.format(seconds, "second");
}

function toDate(value: string | Date) {
  return typeof value === "string" ? new Date(value) : value;
}
