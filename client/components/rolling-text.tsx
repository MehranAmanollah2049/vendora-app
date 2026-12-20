"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";

/** A ticking timer ("0:42") or a like count: only the digits that change roll (PRD §14.1).
 * Screen readers get the plain text. Always left to right. */
export function RollingText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span dir="ltr" aria-hidden className="inline-flex tabular-nums">
        {[...text].map((char, i) => (
          <span
            // From the end, so "10:00" → "9:59" keeps the seconds in place.
            key={text.length - i}
            className="relative inline-flex overflow-hidden"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={char}
                initial={{ y: "-100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ duration: reduce ? 0 : 0.25, ease: "easeOut" }}
              >
                {char}
              </motion.span>
            </AnimatePresence>
          </span>
        ))}
      </span>
    </span>
  );
}
