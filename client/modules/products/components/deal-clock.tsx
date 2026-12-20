"use client";

import { useLocale } from "next-intl";
import { Fragment } from "react";

import { RollingText } from "~/components/rolling-text";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";

const UNITS = ["days", "hours", "minutes", "seconds"] as const;
const TWO_DIGITS = { minimumIntegerDigits: 2 };

/** Seconds as the clock's four parts. */
export function partsOf(seconds: number) {
  return {
    days: Math.floor(seconds / 86_400),
    hours: Math.floor(seconds / 3600) % 24,
    minutes: Math.floor(seconds / 60) % 60,
    seconds: seconds % 60,
  };
}

/** Time left as four white boxes, on red (PRD §4.21, §12.11). Clocks read left
 * to right in every language. Its parent says it to screen readers. */
export function ClockBoxes({
  left,
  className,
  boxClassName,
  colonClassName,
  unitClassName,
}: {
  /** Seconds. */
  left: number;
  className?: string;
  boxClassName: string;
  /** As tall as the boxes. */
  colonClassName: string;
  unitClassName?: string;
}) {
  const t = useT("home");
  const locale = useLocale() as Locale;
  const parts = partsOf(left);
  return (
    <div aria-hidden dir="ltr" className={cn("flex items-start", className)}>
      {UNITS.map((unit, i) => (
        <Fragment key={unit}>
          {i > 0 && (
            <span
              className={cn(
                "grid place-items-center font-bold opacity-70",
                colonClassName,
              )}
            >
              :
            </span>
          )}
          <span className="flex flex-col items-center gap-1">
            <span
              className={cn(
                "bg-background text-link grid place-items-center leading-none",
                boxClassName,
              )}
            >
              <RollingText
                text={formatNumber(parts[unit], locale, TWO_DIGITS)}
              />
            </span>
            <span
              className={cn(
                "text-[11px] font-medium opacity-85",
                unitClassName,
              )}
            >
              {t(unit)}
            </span>
          </span>
        </Fragment>
      ))}
    </div>
  );
}
