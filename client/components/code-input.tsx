"use client";

import { animate, useReducedMotion } from "motion/react";
import { useLocale } from "next-intl";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react";

import { useT } from "~/i18n/use-t";
import type { Locale } from "~/i18n/routing";
import { localizeDigits, toAsciiDigits } from "~/lib/numbers";
import { cn } from "~/lib/utils";

export const CODE_LENGTH = 6;

/** Each digit's text, drawn over its box (the input keeps the value). */
const DIGIT =
  "font-price text-foreground pointer-events-none absolute inset-0 grid place-items-center font-bold";

/** What the boxes show: per box, a turn that changes whenever its digit
 * does (so its layer restarts its CSS animation), when a pasted digit starts,
 * and the digits on their way out. */
type Shown = {
  value: string;
  turn: number[];
  delay: number[];
  leaving: { id: number; index: number; digit: string }[];
};

/** Digits of any set (Persian, Arabic-Indic) as ASCII; the rest dropped. */
const onlyDigits = (text: string) => toAsciiDigits(text).replace(/\D/g, "");

/**
 * A one-time code, one box per digit (PRD §12.9). Paste (or the phone's
 * "from Mail" suggestion) fills every box at once; typing moves forward,
 * Backspace goes back, arrows move. `value` is always ASCII digits; boxes
 * show the locale's digits and read left to right everywhere.
 */
export function CodeInput({
  value,
  onChange,
  readOnly,
  invalid,
  shake,
  label,
  describedBy,
  compact = false,
}: {
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  invalid?: boolean;
  /** Wrong codes so far: each new one shakes the boxes and goes back to the
   * first. */
  shake: number;
  label: string;
  describedBy?: string;
  /** Lower boxes, for dialogs. */
  compact?: boolean;
}) {
  const t = useT("auth.code");
  const locale = useLocale() as Locale;
  const reduce = useReducedMotion();
  const group = useRef<HTMLDivElement>(null);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  const focus = (index: number) => {
    const box = boxes.current[Math.max(0, Math.min(CODE_LENGTH - 1, index))];
    box?.focus();
    box?.select();
  };

  useEffect(() => {
    if (shake === 0 || !group.current) return;
    boxes.current[0]?.focus();
    if (reduce) return;
    const controls = animate(
      group.current,
      { x: [0, -5, 5, -5, 5, 0] },
      { duration: 0.4 },
    );
    return () => controls.complete();
  }, [shake, reduce]);

  // A new digit rises into its box out of a blur and a removed one blurs
  // away upward (owner, 2026-12-25, from their recording). CSS animations
  // (`code-digit-in` / `code-digit-out`, globals.css), so phones run them off
  // the main thread: a digit's layer is new each time it changes, and a
  // leaving digit removes itself when its animation ends.
  const [shown, setShown] = useState<Shown>(() => ({
    value,
    turn: Array<number>(CODE_LENGTH).fill(0),
    delay: Array<number>(CODE_LENGTH).fill(0),
    leaving: [],
  }));
  if (shown.value !== value) {
    const turn = [...shown.turn];
    const delay = Array<number>(CODE_LENGTH).fill(0);
    const leaving = [...shown.leaving];
    let order = 0;
    let id = leaving.reduce(
      (top, l) => Math.max(top, l.id),
      shown.turn.reduce((x, y) => x + y, 0),
    );
    for (let index = 0; index < CODE_LENGTH; index++) {
      if (value[index] === shown.value[index]) continue;
      const old = shown.value[index];
      if (old) leaving.push({ id: ++id, index, digit: old });
      if (value[index]) {
        turn[index]! += 1;
        // A pasted code runs across the boxes.
        delay[index] = order++ * 30;
      }
    }
    setShown({ value, turn, delay, leaving });
  }
  const gone = (id: number) =>
    setShown((s) => ({ ...s, leaving: s.leaving.filter((l) => l.id !== id) }));

  /** Puts `digits` in from box `index` on, keeping the boxes before it. */
  const fill = (index: number, digits: string) => {
    const from = digits.length >= CODE_LENGTH ? 0 : index;
    const next = (value.slice(0, from) + digits).slice(0, CODE_LENGTH);
    onChange(next);
    focus(next.length);
  };

  const handleChange = (
    index: number,
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    let digits = onlyDigits(event.target.value);
    if (!digits) return;
    // Typing into a filled box whose text wasn't selected: keep the new one.
    if (digits.length === 2 && value[index]) {
      digits = digits.replace(value[index], "") || value[index];
    }
    // Autofill drops the whole code into one box: spread it out.
    if (digits.length > 1) return fill(index, digits);
    // The value is always a run of digits from the first box: typing past
    // its end appends, typing over a digit replaces it.
    const at = Math.min(index, value.length);
    onChange(value.slice(0, at) + digits + value.slice(at + 1));
    focus(at + 1);
  };

  const handleKeyDown = (
    index: number,
    event: KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      focus(index + (event.key === "ArrowLeft" ? -1 : 1));
    } else if (event.key === "Backspace" && !readOnly) {
      event.preventDefault();
      const at = value[index] ? index : Math.max(0, index - 1);
      onChange(value.slice(0, at));
      focus(at);
    }
  };

  const handlePaste = (
    index: number,
    event: ClipboardEvent<HTMLInputElement>,
  ) => {
    event.preventDefault();
    const digits = onlyDigits(event.clipboardData.getData("text"));
    if (digits && !readOnly) fill(index, digits);
  };

  const size = compact ? "text-xl" : "text-[28px] md:text-[22px]";
  return (
    <div
      ref={group}
      dir="ltr"
      role="group"
      aria-label={label}
      aria-describedby={describedBy}
      className={cn("grid gap-2", "grid-cols-6")}
    >
      {Array.from({ length: CODE_LENGTH }, (_, index) => (
        <div
          key={index}
          className="relative min-w-0 overflow-hidden rounded-xl"
        >
          <input
            ref={(element) => {
              boxes.current[index] = element;
            }}
            type="text"
            inputMode="numeric"
            // Lets phones offer the code from the email.
            autoComplete={index === 0 ? "one-time-code" : "off"}
            maxLength={CODE_LENGTH}
            aria-label={t("digit", { n: index + 1, total: CODE_LENGTH })}
            aria-invalid={invalid || undefined}
            autoFocus={index === 0}
            readOnly={readOnly}
            value={localizeDigits(value[index] ?? "", locale)}
            onChange={(event) => handleChange(index, event)}
            onKeyDown={(event) => handleKeyDown(index, event)}
            onPaste={(event) => handlePaste(index, event)}
            onFocus={(event) => event.target.select()}
            data-filled={value[index] ? "" : undefined}
            className={cn(
              "border-badge-border bg-background font-price data-filled:border-foreground aria-invalid:border-link focus:border-brand w-full min-w-0 rounded-xl border text-center font-bold text-transparent caret-transparent transition-[border-color] duration-200 outline-none selection:bg-transparent selection:text-transparent",
              compact ? "h-12" : "h-[58px]",
              size,
            )}
          />
          {/* The digit drawn over the box, so it can animate; the input keeps
            the value for typing, paste and autofill. */}
          {shown.leaving
            .filter((l) => l.index === index)
            .map((l) => (
              <span
                key={`out-${l.id}`}
                aria-hidden
                onAnimationEnd={() => gone(l.id)}
                className={cn(DIGIT, size, "code-digit-out")}
              >
                {localizeDigits(l.digit, locale)}
              </span>
            ))}
          {value[index] && (
            <span
              key={`in-${shown.turn[index]}`}
              aria-hidden
              style={{ animationDelay: `${shown.delay[index]}ms` }}
              className={cn(
                DIGIT,
                size,
                // Not on the first paint: only a digit that just came.
                shown.turn[index]! > 0 && "code-digit-in",
              )}
            >
              {localizeDigits(value[index], locale)}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
