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
import { cn } from "~/lib/utils";

export const CODE_LENGTH = 6;

/** A digit slides this far, from or past the box's clipped edge, with a
 * light blur; entering and leaving move the same way (owner, 2026-12-25). */
const SLIDE = 26;
/** Blur and slide move together, the blur growing toward the edge, so a
 * digit has all but vanished as it reaches the box's edge (owner,
 * 2026-12-25). */
const TRAIL = ["blur(0px)", "blur(2px)", "blur(7px)"];
const PATH = [0, -SLIDE * 0.5, -SLIDE];
const MOTION = { duration: 0.32, ease: [0.25, 1, 0.5, 1] } as const;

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
  const digits = useRef<(HTMLSpanElement | null)[]>([]);
  const ghosts = useRef<(HTMLSpanElement | null)[]>([]);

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

  // A new digit rises into its box from the bottom out of a blur, and a
  // removed one leaves through the top (owner, 2026-12-25, from their
  // recording); a pasted code runs across the boxes. Each move plays out on
  // its own, so holding Backspace sends every digit up in turn.
  const shown = useRef(value);
  const leaving = useRef(0);
  useEffect(() => {
    const before = shown.current;
    shown.current = value;
    if (reduce) return;
    let order = 0;
    for (let index = 0; index < CODE_LENGTH; index++) {
      // The old digit leaves on its own layer, under the box's clip.
      const ghost = ghosts.current[index];
      if (ghost && before[index] && before[index] !== value[index]) {
        const turn = String(++leaving.current);
        ghost.dataset.turn = turn;
        ghost.textContent = localizeDigits(before[index], locale);
        void animate(ghost, { filter: TRAIL, y: PATH }, MOTION).then(() => {
          // A newer digit may be leaving this box by now: leave it be.
          if (ghost.dataset.turn === turn) ghost.textContent = "";
        });
      }
      const digit = digits.current[index];
      if (!digit || !value[index] || value[index] === before[index]) continue;
      animate(
        digit,
        { filter: [...TRAIL].reverse(), y: PATH.map((y) => -y).reverse() },
        { ...MOTION, delay: order++ * 0.04 },
      );
    }
    // `locale` only spells the digits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, reduce]);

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
              compact ? "h-12 text-xl" : "h-[58px] text-[28px] md:text-[22px]",
            )}
          />
          {/* The digit drawn over the box, so it can animate; the input keeps
            the value for typing, paste and autofill. */}
          <span
            aria-hidden
            ref={(element) => {
              digits.current[index] = element;
            }}
            className={cn(
              "font-price text-foreground pointer-events-none absolute inset-0 grid place-items-center font-bold",
              compact ? "text-xl" : "text-[28px] md:text-[22px]",
            )}
          >
            {localizeDigits(value[index] ?? "", locale)}
          </span>
          <span
            aria-hidden
            ref={(element) => {
              ghosts.current[index] = element;
            }}
            className={cn(
              "font-price text-foreground pointer-events-none absolute inset-0 grid place-items-center font-bold",
              compact ? "text-xl" : "text-[28px] md:text-[22px]",
            )}
          />
        </div>
      ))}
    </div>
  );
}
