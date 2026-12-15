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
