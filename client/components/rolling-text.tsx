"use client";

import { useState } from "react";

/** A char a position shows or showed; `key` counts its changes. */
type Shown = { key: number; char: string };
/** Leaving chars kept per position, for fast changes to stack. */
const KEEP = 2;

/** A ticking timer ("0:42") or a count: only the digits that change roll
 * (PRD §14.1). Down (default, a countdown): the new digit comes from above;
 * up: from below. Leaving digits go the same way, even those still on their
 * way in, so fast changes (a stepper pressed quickly, 5 → 6 → 5) stack up
 * instead of colliding. Plain CSS (globals.css `.rolling-*`): no measuring
 * and no layout on a tick, only transforms. Screen readers get the plain
 * text. Always left to right. */
export function RollingText({
  text,
  up = false,
  className,
}: {
  text: string;
  /** The value went up. */
  up?: boolean;
  className?: string;
}) {
  // Per position, counted from the end so "10:00" → "9:59" keeps the
  // seconds in place: the chars it showed, newest last.
  const [seen, setSeen] = useState(() => ({
    text,
    shown: [...text].reverse().map((char): Shown[] => [{ key: 0, char }]),
  }));
  if (seen.text !== text) {
    setSeen({
      text,
      shown: [...text].reverse().map((char, i) => {
        const had = seen.shown[i];
        const last = had?.at(-1);
        if (!had || !last) return [{ key: 0, char }];
        if (last.char === char) return had;
        return [...had.slice(-KEEP), { key: last.key + 1, char }];
      }),
    });
  }
  const positions = [...seen.shown].reverse();
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span
        dir="ltr"
        aria-hidden
        data-up={up || undefined}
        className="inline-flex tabular-nums"
      >
        {positions.map((chars, i) => (
          <span
            key={positions.length - 1 - i}
            className="relative inline-flex overflow-hidden"
          >
            {chars.map(({ key, char }, j) => (
              <span
                key={key}
                className={
                  j < chars.length - 1
                    ? "rolling-out"
                    : key > 0
                      ? "rolling-in"
                      : undefined
                }
              >
                {char}
              </span>
            ))}
          </span>
        ))}
      </span>
    </span>
  );
}
