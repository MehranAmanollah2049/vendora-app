"use client";

import { animate, useReducedMotion } from "motion/react";
import { useLocale } from "next-intl";
import { useLayoutEffect, useRef } from "react";

import type { Locale } from "~/i18n/routing";
import { formatMoney } from "~/lib/money";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";

/** `n` (a frame of the count) as text: cents as USD, or a number rounded
 * like the target `value`. */
function show(
  n: number,
  value: number,
  money: boolean,
  locale: Locale,
  options?: Intl.NumberFormatOptions,
) {
  if (money) return formatMoney(Math.round(n), locale, options);
  return formatNumber(
    Number.isInteger(value) && !options ? Math.round(n) : n,
    locale,
    options,
  );
}

/** When each page (path) showed its first number, since the browser loaded. */
const opened = new Map<string, number>();
/** Numbers that come this soon after it count up with it. */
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
 * Every number on screen goes through this (PRD §14.1): it counts up from 0
 * once, when its page opens (~0.8s, ease-out), in view or not, and counts on
 * to the new value when it changes. Digits come from `Intl` in the page's locale
 * at every frame, so the moving digits match the final text; `tabular-nums`
 * keeps the width still. Reduced motion shows the final value at once.
 * Screen readers get the final text only.
 *
 * `money` treats `value` as integer cents (the API's unit) and formats it
 * as USD; otherwise a plain number (decimals kept if `value` has them).
 * `options` changes the format; pass a constant, a new object restarts the
 * count.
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
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  // The value on screen now, where the next count starts from.
  const shown = useRef<number>(null);

  const format = (n: number) => show(n, value, money, locale, options);

  // Before paint, so a number that doesn't count never shows its 0.
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const opening = shown.current === null && isOpening();
    if (reduce || (shown.current === null && !opening)) {
      shown.current = value;
      node.textContent = show(value, value, money, locale, options);
      return;
    }
    const controls = animate(shown.current ?? 0, value, {
      duration: 0.8,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (n) => {
        shown.current = n;
        node.textContent = show(n, value, money, locale, options);
      },
    });
    return () => controls.stop();
  }, [reduce, value, money, locale, options]);

  return (
    <span className={cn("tabular-nums", className)}>
      <span ref={ref} aria-hidden>
        {format(0)}
      </span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}
