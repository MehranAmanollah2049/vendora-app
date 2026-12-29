import { useLocale } from "next-intl";

import type { Locale } from "~/i18n/routing";
import { formatNumber } from "~/lib/numbers";

const UNITS = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
] as const;

/** A story's age, short: "2h", "30m" (PRD §4.26), in the page's digits. */
export function useAgo() {
  const locale = useLocale() as Locale;
  return (iso: string) => {
    const ms = Math.max(60_000, Date.now() - Date.parse(iso));
    const [unit, size] = UNITS.find(([, size]) => ms >= size)!;
    return formatNumber(Math.floor(ms / size), locale, {
      style: "unit",
      unit,
      unitDisplay: "narrow",
    });
  };
}
