"use client";

import { animate, useReducedMotion } from "motion/react";
import { useLocale } from "next-intl";
import {
  useEffect,
  useRef,
  type ChangeEvent,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react";

import { useT } from "~/i18n/use-t";
import type { Locale } from "~/i18n/routing";
import { localizeDigits, toAsciiDigits } from "~/lib/numbers";

export const CODE_LENGTH = 6;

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

  return (
    <div
      ref={group}
      dir="ltr"
      role="group"
      aria-label={label}
      aria-describedby={describedBy}
      className="grid grid-cols-6 gap-2"
    >
      {Array.from({ length: CODE_LENGTH }, (_, index) => (
        <input
          key={index}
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
          className="border-badge-border bg-background font-price caret-brand selection:text-foreground data-filled:border-foreground aria-invalid:border-link focus:border-brand focus:ring-brand/12 h-[58px] w-full min-w-0 rounded-xl border text-center text-[28px] font-bold transition-[border-color,box-shadow] duration-200 outline-none selection:bg-transparent focus:ring-3 md:text-[22px]"
        />
      ))}
    </div>
  );
}
