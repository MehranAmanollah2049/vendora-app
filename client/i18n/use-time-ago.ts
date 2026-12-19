import { useLocale, useNow } from "next-intl";

import { formatDayMonth, isDayBefore, isSameDay } from "~/lib/dates";

import type { Locale } from "./routing";
import { useT } from "./use-t";

const MINUTE = 60_000;

/** How long ago something happened, short: "10 min", "3 h", "Yesterday", then
 * the date. Keeps itself up to date. */
export function useTimeAgo() {
  const t = useT("common.time");
  const locale = useLocale() as Locale;
  const now = useNow({ updateInterval: MINUTE });
  return (iso: string): string => {
    const then = new Date(iso);
    const minutes = Math.floor((now.getTime() - then.getTime()) / MINUTE);
    if (minutes < 1) return t("now");
    if (minutes < 60) return t("minutes", { n: minutes });
    if (isSameDay(then, now)) {
      return t("hours", { n: Math.floor(minutes / 60) });
    }
    if (isDayBefore(then, now)) return t("yesterday");
    return formatDayMonth(iso, locale);
  };
}
