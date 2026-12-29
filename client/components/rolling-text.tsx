"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";

/** Up: the new digit comes from below; down (default, a countdown): from
 * above. Leaving digits go the same way, even those still on their way. */
const roll = {
  enter: (up: boolean) => ({ y: up ? "100%" : "-100%" }),
  center: { y: 0 },
  exit: (up: boolean) => ({ y: up ? "-100%" : "100%" }),
};

/** A ticking timer ("0:42") or a count: only the digits that change roll
 * (PRD §14.1). Every change gets its own key, so fast changes (a stepper
 * pressed quickly, 5 → 6 → 5) stack up instead of colliding. Screen readers
 * get the plain text. Always left to right. */
export function RollingText({
  text,
  up = false,
  intro = false,
  className,
}: {
  text: string;
  /** The value went up. */
  up?: boolean;
  /** Roll every character in on mount, a quick cascade (a page opening). */
  intro?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion();
  // How many times each position, counted from the end, has changed.
  const [seen, setSeen] = useState({ text, changes: [] as number[] });
  if (seen.text !== text) {
    const chars = [...text].reverse();
    const before = [...seen.text].reverse();
    setSeen({
      text,
      changes: chars.map(
        (c, i) => (seen.changes[i] ?? 0) + (c === before[i] ? 0 : 1),
      ),
    });
  }
  const chars = [...text];
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span dir="ltr" aria-hidden className="inline-flex tabular-nums">
        {chars.map((char, i) => {
          // From the end, so "10:00" → "9:59" keeps the seconds in place.
          const fromEnd = chars.length - 1 - i;
          return (
            <span
              key={fromEnd}
              className="relative inline-flex overflow-hidden"
            >
              <AnimatePresence mode="popLayout" initial={intro} custom={up}>
                <motion.span
                  key={`${seen.changes[fromEnd] ?? 0}`}
                  custom={up}
                  variants={roll}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={
                    reduce
                      ? { duration: 0 }
                      : intro && !seen.changes[fromEnd]
                        ? { duration: 0.45, ease: "easeOut", delay: i * 0.035 }
                        : { duration: 0.25, ease: "easeOut" }
                  }
                >
                  {char}
                </motion.span>
              </AnimatePresence>
            </span>
          );
        })}
      </span>
    </span>
  );
}
