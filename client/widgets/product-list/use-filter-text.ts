"use client";

import { useLocale } from "next-intl";

import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatMoney } from "~/lib/money";
import { formatNumber, localizeDigits } from "~/lib/numbers";
import { shownUnit } from "~/lib/units";

const WHOLE = { maximumFractionDigits: 0 };

/** "256 GB": a number and its unit. */
const AMOUNT = /^(\d+(?:\.\d+)?) (\S+)$/;

/** How filter values are written, in the panel and on the chips. */
export function useFilterText() {
  const t = useT("filters");
  const locale = useLocale() as Locale;
  /** "mAh" in the page's language, if it has a word for it. */
  const unit = (unit: string | null) =>
    unit === null
      ? undefined
      : t.has(`units.${unit}`)
        ? t(`units.${unit}`)
        : unit;
  /** An amount stored in `stored` units, as the page shows it: US units in
   * English (PRD §13.3), one decimal once converted. */
  const measure = (stored: string | null) => {
    const shown = shownUnit(stored, locale);
    const converted = shown.factor !== 1;
    const value = (n: number) =>
      converted ? Math.round(n * shown.factor * 10) / 10 : n;
    return {
      unit: unit(shown.unit),
      value,
      format: (n: number) => formatNumber(value(n), locale),
      /** A shown number back in stored units, kept short for the URL. */
      toStored: (n: number) =>
        converted ? Math.round((n / shown.factor) * 1000) / 1000 : n,
    };
  };
  /** "256 GB" → "۲۵۶ گیگابایت": the number and its unit in the page's
   * language; `null` for text that is no amount. */
  const amount = (text: string) => {
    const [, number, stored] = AMOUNT.exec(text) ?? [];
    if (!number || !stored) return null;
    const m = measure(stored);
    return `${m.format(Number(number))} ${m.unit}`;
  };
  return {
    measure,
    amount,
    /** "256 GB" → "۲۵۶ GB"; an amount English shows in US units is
     * converted: "1 m" → "3.3 ft". */
    label: (text: string) => {
      const stored = AMOUNT.exec(text)?.[2] ?? null;
      return shownUnit(stored, locale).factor === 1
        ? localizeDigits(text, locale)
        : amount(text)!;
    },
    number: (value: number) => formatNumber(value, locale),
    /** Cents, without ".00". */
    money: (cents: number) =>
      formatMoney(cents, locale, cents % 100 === 0 ? WHOLE : undefined),
    discount: (step: number) =>
      step === 1
        ? t("onSale")
        : t("percentOff", {
            percent: formatNumber(step / 100, locale, { style: "percent" }),
          }),
  };
}

/** The price bar runs over whole dollars around what there is. */
export const priceBounds = ({ min, max }: { min: number; max: number }) => ({
  min: Math.floor(min / 100) * 100,
  max: Math.ceil(max / 100) * 100,
});
