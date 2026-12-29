"use client";

import { useLocale } from "next-intl";
import { useState } from "react";

import type { Locale } from "~/i18n/routing";
import { formatMoney } from "~/lib/money";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";

import { RollingText } from "./rolling-text";

/** `value` as text: cents as USD, or a number rounded like it. */
function show(
  value: number,
  money: boolean,
  locale: Locale,
  options?: Intl.NumberFormatOptions,
) {
  if (money) return formatMoney(value, locale, options);
  return formatNumber(value, locale, options);
}

const MARKS = /[\u200e\u200f\u061c]/g;
/** Runs: a number (digits in any script and their separators), spaces,
 * and the rest (a currency, a percent sign). */
const NUMBER_RUN = /[\p{Nd}٬٫,.]+|\s+|[^\p{Nd}٬٫,.\s]+/gu;

/** The text in the order it shows, left to right: rolling digits sit side by
 * side, so the browser can't reorder them. A string that starts right to
 * left ("‏۱٬۰۴۹٫۰۰ US$" in ar/ckb) shows its runs reversed ("US$ ۱٬۰۴۹٫۰۰"),
 * and every run itself reads left to right. */
export function visualOrder(text: string): string {
  const rtl = text.startsWith("\u200f") || text.startsWith("\u061c");
  const runs = text.replace(MARKS, "").match(NUMBER_RUN) ?? [];
  return (rtl ? runs.reverse() : runs).join("");
}

/** When each page (path) showed its first number, since the browser loaded. */
const opened = new Map<string, number>();
/** Numbers that come this soon after it roll in with it. */
const OPENING_MS = 1000;

/** Is the page opening for the first time? Not on Back, nor for what appears
 * later: the next products of a list, another sort, a menu. */
function isOpening(): boolean {
  const path = window.location.pathname;
  const now = performance.now();
  const since = opened.get(path) ?? now;
  opened.set(path, since);
  return now - since < OPENING_MS;
}

/**
 * Every number on screen goes through this (PRD §14.1), with the counter's
 * rolling digits (owner, 2026-12-29): when its page opens, its digits roll
 * up into place in a quick cascade, in view or not; when the value changes,
 * only the digits that change roll, up for more and down for less. Digits
 * come from `Intl` in the page's locale; `tabular-nums` keeps the width
 * still. Reduced motion shows the value at once. Screen readers get the
 * final text only.
 *
 * `money` treats `value` as integer cents (the API's unit) and formats it
 * as USD; otherwise a plain number (decimals kept if `value` has them).
 * `options` changes the format.
 */
export function AnimatedNumber({
  value,
  money = false,
  options,
  className,
}: {
  value: number;
  money?: boolean;
  options?: Intl.NumberFormatOptions;
  className?: string;
}) {
  const locale = useLocale() as Locale;
  // Decided once, when it first shows: only a page that is opening rolls in.
  const [intro] = useState(() => typeof window === "undefined" || isOpening());
  const [last, setLast] = useState({ value, up: true });
  if (last.value !== value) setLast({ value, up: value > last.value });
  return (
    <RollingText
      text={visualOrder(show(value, money, locale, options))}
      up={last.up}
      intro={intro}
      className={cn("tabular-nums", className)}
    />
  );
}
