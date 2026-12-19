"use client";

import { useLocale } from "next-intl";

import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatMoney } from "~/lib/money";
import { formatNumber, localizeDigits } from "~/lib/numbers";

const WHOLE = { maximumFractionDigits: 0 };

/** How filter values are written, in the panel and on the chips. */
export function useFilterText() {
  const t = useT("filters");
  const locale = useLocale() as Locale;
  return {
    /** "256 GB" → "۲۵۶ GB". */
    label: (text: string) => localizeDigits(text, locale),
    number: (value: number) => formatNumber(value, locale),
    /** "mAh" in the page's language, if it has a word for it. */
    unit: (unit: string | null) =>
      unit === null
        ? undefined
        : t.has(`units.${unit}`)
          ? t(`units.${unit}`)
          : unit,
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
