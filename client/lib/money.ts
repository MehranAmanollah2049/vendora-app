// Money is USD integer cents in the API (PRD §4.4); entered in dollars,
// shown with Intl in the page's locale (PRD §13.3).
import type { Locale } from "~/i18n/routing";

import { NUMBER_LOCALE, toAsciiDigits } from "./numbers";

/** 1250 → "$12.50" (en), "۱۲٫۵۰ $" (fa). */
export function formatMoney(
  cents: number,
  locale: Locale,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(NUMBER_LOCALE[locale], {
    style: "currency",
    currency: "USD",
    ...options,
  }).format(cents / 100);
}

/** What a money field accepts while typing: digits, then up to two decimals. */
const MONEY_TEXT = /^\d*(\.\d{0,2})?$/;

/** Any digit set to ASCII, then drops "$", "," and spaces. */
export function cleanMoneyText(text: string): string {
  return toAsciiDigits(text).replace(/[$,\s]/g, "");
}

/** Whether `text` (cleaned) can be typed into a money field. */
export function isMoneyText(text: string): boolean {
  return MONEY_TEXT.test(cleanMoneyText(text));
}

/** "12.50" → 1250, "۱۲" → 1200, ".5" → 50; `null` for empty or invalid
 * text. Done on the digits, so no float rounding creeps in. */
export function parseMoney(text: string): number | null {
  const clean = cleanMoneyText(text);
  if (!MONEY_TEXT.test(clean) || clean === "" || clean === ".") return null;
  const [whole = "", fraction = ""] = clean.split(".");
  return Number(whole || "0") * 100 + Number(fraction.padEnd(2, "0"));
}

/** 1250 → "12.50", for a money field's text; "" for none. */
export function moneyText(cents: number | null): string {
  if (cents === null) return "";
  const whole = Math.floor(cents / 100);
  const fraction = String(cents % 100).padStart(2, "0");
  return `${whole}.${fraction}`;
}
