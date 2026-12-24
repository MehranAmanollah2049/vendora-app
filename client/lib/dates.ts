// Dates in the page's locale (PRD §13.3): Solar Hijri in fa, Gregorian
// elsewhere; the user's time zone unless one is given.
import type { Locale } from "~/i18n/routing";

import { INTL_LOCALE } from "./numbers";

/** A calendar date, e.g. "Mar 20, 2024" (en), "۱ فروردین ۱۴۰۳" (fa). */
export function formatDate(
  iso: string,
  locale: Locale,
  timeZone?: string,
): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    dateStyle: "medium",
    timeZone,
  }).format(new Date(iso));
}

/** A date and time, 24-hour clock. */
export function formatDateTime(
  iso: string,
  locale: Locale,
  timeZone?: string,
): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    dateStyle: "medium",
    timeStyle: "short",
    hourCycle: "h23",
    timeZone,
  }).format(new Date(iso));
}

/** A day without its year, e.g. "Dec 12" (en), "۲۱ آذر" (fa). */
export function formatDayMonth(
  iso: string,
  locale: Locale,
  timeZone?: string,
): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    month: "short",
    day: "numeric",
    timeZone,
  }).format(new Date(iso));
}

/** A day without its year and a 24-hour time, e.g. "Dec 12, 08:30". */
export function formatDayTime(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
}

/** "08:30" today, else the day ("Dec 12"): a when that fits a small card. */
export function formatWhen(iso: string, locale: Locale, now = new Date()) {
  const at = new Date(iso);
  return isSameDay(at, now)
    ? new Intl.DateTimeFormat(INTL_LOCALE[locale], {
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(at)
    : formatDayMonth(iso, locale);
}

/** Both on the same calendar day, in the user's time zone. */
export function isSameDay(a: Date, b: Date): boolean {
  return a.toDateString() === b.toDateString();
}

/** `day` is the calendar day before `other`'s. */
export function isDayBefore(day: Date, other: Date): boolean {
  const before = new Date(other);
  before.setDate(before.getDate() - 1);
  return isSameDay(day, before);
}

/** "March 2020" (en), "اسفند ۱۳۹۸" (fa). In UTC, so the server's HTML and the
 * browser agree. */
export function formatMonthYear(iso: string, locale: Locale): string {
  const parts = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).formatToParts(new Date(iso));
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  // Intl puts the Persian year first.
  return `${part("month")} ${part("year")}`;
}
