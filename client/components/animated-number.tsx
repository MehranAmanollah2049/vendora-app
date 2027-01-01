"use client";

import { animate, useReducedMotion } from "motion/react";
import { useLocale } from "next-intl";
import { useLayoutEffect, useRef, useState } from "react";

import type { Locale } from "~/i18n/routing";
import { formatMoney } from "~/lib/money";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";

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

/** Numbers off screen as their page opens settle at once (2027-01-01): nobody
 * sees them roll, and every rolling number costs work on every frame while
 * the page is still settling. One observer for all; it answers once each. */
const settlers = new WeakMap<Element, () => void>();
let watcher: IntersectionObserver | undefined;
function settleIfHidden(el: Element, settle: () => void): () => void {
  if (typeof IntersectionObserver === "undefined") return () => {};
  watcher ??= new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      watcher!.unobserve(target);
      if (!isIntersecting) settlers.get(target)?.();
      settlers.delete(target);
    }
  });
  settlers.set(el, settle);
  watcher.observe(el);
  return () => {
    watcher!.unobserve(el);
    settlers.delete(el);
  };
}

const DIGIT = /\p{Nd}/u;
/** Group separators: hidden with the leading zeros they sit between. */
const GROUP = /[,٬]/;
const DECIMAL = /[.٫]/;
/** A column's strip: 0–9 and a second 0, so 9 → 10 keeps rolling up. */
const CELLS = Array.from({ length: 11 }, (_, i) => i % 10);
/** The strip as one text node, a digit a line: a number on every product
 * card stays a few elements per digit, not a dozen. */
const stripOf = (zero: number) =>
  CELLS.map((d) => String.fromCodePoint(zero + d)).join("\n");

/** A digit's value and its script's zero: ASCII, Arabic-Indic and Persian
 * digits all start on a multiple of 16. */
function digitOf(char: string) {
  const code = char.codePointAt(0)!;
  return { value: code % 16, zero: code - (code % 16) };
}

/** How far a column rolls, from strip position `from` to `digit`: forward
 * when the value went up, back when it went down, and one more full turn
 * when the change runs through it (more than its column is worth), so the
 * last digits spin like a counter's without strobing. */
export function travel(
  from: number,
  digit: number,
  place: number,
  change: number,
): number {
  const turn = Math.abs(change) >= 10 ** (place + 1) ? 10 : 0;
  return change >= 0
    ? ((((digit - from) % 10) + 10) % 10) + turn
    : -((((from - digit) % 10) + 10) % 10) - turn;
}

/**
 * Every number on screen goes through this (PRD §14.1): a counter whose
 * digits roll (owner, 2026-12-29). When its page opens it counts up from 0,
 * the last digit spinning and the others turning over as it carries, in
 * view or not; when the value changes it counts on from the old one. The
 * server sends 0, so the number never blanks out before the page runs.
 * Digits come from `Intl` in the page's locale; every column keeps its
 * width. Reduced motion shows the value at once. Screen readers get the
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
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  // The value last aimed at (its digits as one whole number); null before
  // it first shows.
  const shown = useRef<number>(null);
  // Where each column's strip stands now, by place.
  const at = useRef(new Map<number, number>());
  // Decided once: the server and an opening page draw 0, then count.
  const [intro] = useState(() => typeof window === "undefined" || isOpening());
  const text = visualOrder(show(value, money, locale, options));
  const chars = [...text];
  const digits = chars.filter((c) => DIGIT.test(c));
  const point = chars.findIndex((c) => DECIMAL.test(c));
  const decimals =
    point < 0 ? 0 : chars.slice(point).filter((c) => DIGIT.test(c)).length;
  // Each character's column, counted from the last digit; a separator takes
  // the column of the digit before it.
  const places: number[] = [];
  let left = digits.length;
  for (const c of chars) {
    if (DIGIT.test(c)) left--;
    places.push(left);
  }
  // Columns before the first digit of 0 (and their separators): no width.
  const leading = (place: number) => intro && place > decimals;

  // Before paint, so a number that doesn't count never shows its 0.
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    delete root.dataset.still;
    // Looked up once, not on every frame.
    const columns = [...root.querySelectorAll<HTMLElement>("[data-place]")].map(
      (el) => ({
        el,
        place: Number(el.dataset.place),
        strip: el.querySelector<HTMLElement>("[data-strip]"),
      }),
    );
    const goal = digits.map((c) => digitOf(c).value);
    const target = Number(goal.join("") || 0);
    const count = goal.length;
    const draw = (pos: (place: number) => number) => {
      // From the first column on: while it and every column before it
      // still stand on their first 0, it has no 0 to show; it opens once its
      // first digit is a third of the way in.
      const blank: boolean[] = [];
      const lead: boolean[] = [];
      let zero = true;
      let closed = true;
      for (let place = count - 1; place >= 0; place--) {
        const p = pos(place);
        at.current.set(place, p);
        zero = zero && place > decimals && p < 1;
        closed = closed && place > decimals && p < 0.35;
        blank[place] = zero;
        lead[place] = closed;
      }
      for (const { el, place, strip } of columns) {
        el.toggleAttribute("data-lead", !!lead[place]);
        el.toggleAttribute("data-blank", !!blank[place]);
        if (strip) {
          const p = (((at.current.get(place) ?? 0) % 10) + 10) % 10;
          strip.style.transform = `translateY(${(-p / CELLS.length) * 100}%)`;
        }
      }
    };
    const from = new Map(at.current);
    const start = (place: number) => (((from.get(place) ?? 0) % 10) + 10) % 10;
    const fresh = shown.current === null;
    shown.current ??= 0;
    if (reduce || (fresh && !intro)) {
      shown.current = target;
      draw((place) => goal[count - 1 - place]!);
      return;
    }
    const change = target - shown.current;
    shown.current = target;
    const moves = goal.map((_, i) => {
      const place = count - 1 - i;
      return travel(start(place), goal[i]!, place, change);
    });
    const move = (t: number) =>
      draw((place) => start(place) + moves[count - 1 - place]! * t);
    move(0);
    const controls = animate(0, 1, {
      duration: fresh ? 1.1 : 0.6,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: move,
    });
    // Its columns snap open too (data-still), with no width transition.
    const unwatch = fresh
      ? settleIfHidden(root, () => {
          controls.stop();
          root.dataset.still = "";
          move(1);
        })
      : undefined;
    return () => {
      controls.stop();
      unwatch?.();
    };
  }, [text, reduce]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <span className={cn("tabular-nums", className)}>
      <span className="sr-only">{text}</span>
      <span ref={ref} dir="ltr" aria-hidden className="inline-flex">
        {chars.map((c, i) => {
          const fromEnd = chars.length - 1 - i;
          const group = GROUP.test(c);
          // A column opens from no width as its first digit rolls in.
          const column =
            "inline-grid grid-cols-[1fr] overflow-hidden transition-[grid-template-columns] duration-300 ease-out data-lead:grid-cols-[0fr] [[data-still]_&]:transition-none";
          if (!DIGIT.test(c))
            return (
              <span
                key={`c${fromEnd}`}
                data-place={group ? places[i] : undefined}
                data-lead={(group && leading(places[i]!)) || undefined}
                className={column}
              >
                <span className="min-w-0 whitespace-pre">{c}</span>
              </span>
            );
          const { zero } = digitOf(c);
          return (
            <span
              key={`d${places[i]}`}
              data-place={places[i]}
              data-lead={leading(places[i]!) || undefined}
              data-blank={leading(places[i]!) || undefined}
              className={cn(
                column,
                "[&[data-blank]_[data-strip]]:first-line:text-transparent",
              )}
            >
              <span className="relative min-w-0">
                <span className="invisible">{c}</span>
                <span
                  data-strip=""
                  className="absolute inset-x-0 top-0 block text-center whitespace-pre"
                >
                  {stripOf(zero)}
                </span>
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
