"use client";

import { animate, useInView, useReducedMotion } from "motion/react";
import { useLocale } from "next-intl";
import { useEffect, useRef } from "react";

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

/**
 * Every number on screen goes through this (PRD §14.1): it counts up from 0
 * the first time it scrolls into view (~0.8s, ease-out) and counts to the
 * new value when it changes. Digits come from `Intl` in the page's locale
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
  const inView = useInView(ref, { once: true, margin: "0px 0px -10% 0px" });
  const reduce = useReducedMotion();
  // The value on screen now, where the next count starts from.
  const shown = useRef(0);

  const format = (n: number) => show(n, value, money, locale, options);

  useEffect(() => {
    const node = ref.current;
    if (!node || !inView) return;
    if (reduce) {
      shown.current = value;
      node.textContent = show(value, value, money, locale, options);
      return;
    }
    const controls = animate(shown.current, value, {
      duration: 0.8,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (n) => {
        shown.current = n;
        node.textContent = show(n, value, money, locale, options);
      },
    });
    return () => controls.stop();
  }, [inView, reduce, value, money, locale, options]);

  return (
    <span className={cn("tabular-nums", className)}>
      <span ref={ref} aria-hidden>
        {format(0)}
      </span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}
