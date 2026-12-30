// The catalog stores metric amounts; English shows US units (owner,
// 2026-12-30, PRD §13.3). Screen inches, watch mm and liters (US brands sell
// bags and bins in L too) stay as stored.
import type { Locale } from "~/i18n/routing";

const US: Record<string, [unit: string, per: number]> = {
  kg: ["lb", 2.20462],
  ml: ["fl oz", 0.033814],
  m: ["ft", 3.28084],
};

/** The unit an amount stored in `unit` shows in, and the factor from the
 * stored number to the shown one. */
export function shownUnit(unit: string | null, locale: Locale) {
  const us = locale === "en" && unit ? US[unit] : undefined;
  return us ? { unit: us[0], factor: us[1] } : { unit, factor: 1 };
}
