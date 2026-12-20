// Locale-aware numbers (PRD §13.3): every RTL locale (fa, ar, ckb) shows
// Persian digits ۰–۹ (owner, 2026-12-15), en Latin digits. Input in any digit set is read as ASCII.
import { dirOf, type Locale } from "~/i18n/routing";

/** The full Intl tag for each locale: digits and calendar pinned, so no
 * browser default can change them (fa dates are Solar Hijri). Chromium can
 * lack ckb data: Arabic stands in, or it would fall back to Latin digits. */
export const INTL_LOCALE: Record<Locale, string | string[]> = {
  en: "en-US",
  fa: "fa-IR-u-nu-arabext-ca-persian",
  ar: "ar-IQ-u-nu-arabext-ca-gregory",
  ckb: ["ckb-IQ-u-nu-arabext-ca-gregory", "ar-IQ-u-nu-arabext-ca-gregory"],
};

/** For numbers and money, ckb is always the Arabic stand-in: Node has ckb data
 * and Chromium may not, and they place "$" differently, so a price in the
 * server's HTML wouldn't match the browser's. */
export const NUMBER_LOCALE = {
  ...INTL_LOCALE,
  ckb: "ar-IQ-u-nu-arabext-ca-gregory",
};

const PERSIAN_ZERO = 0x06f0;
const ARABIC_ZERO = 0x0660;

/** "۱۲٫۵" or "١٢٫٥" → "12.5": Persian and Arabic-Indic digits and the
 * Arabic decimal and thousands separators become ASCII. */
export function toAsciiDigits(text: string): string {
  return text
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - PERSIAN_ZERO))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - ARABIC_ZERO))
    .replace(/٫/g, ".")
    .replace(/٬/g, ",");
}

const formatters = new Map<string, Intl.NumberFormat>();

/** Making a formatter is slow, and a page counts up dozens of numbers at
 * every frame: one per format is kept. */
export function formatNumber(
  value: number,
  locale: Locale,
  options?: Intl.NumberFormatOptions,
): string {
  const key = locale + JSON.stringify(options);
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(NUMBER_LOCALE[locale], options);
    formatters.set(key, formatter);
  }
  return formatter.format(value);
}

/** Any ASCII or Arabic-Indic digit in `text` → Persian in RTL locales
 * (owner rule: RTL numbers are always Persian). For text that no `Intl`
 * formatter produced: translated messages and their values. */
export function localizeDigits(text: string, locale: Locale): string {
  if (dirOf(locale) !== "rtl") return text;
  return text.replace(/[0-9٠-٩]/g, (d) =>
    String.fromCharCode(PERSIAN_ZERO + (toAsciiDigits(d).charCodeAt(0) - 48)),
  );
}

/** The format of a count: 18400 → "18.4K", from `from` up. */
export const compact = (value: number, from: number) =>
  value >= from
    ? ({ notation: "compact", maximumFractionDigits: 1 } as const)
    : undefined;
