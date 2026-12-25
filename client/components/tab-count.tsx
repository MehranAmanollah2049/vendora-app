"use client";

import { useLocale } from "next-intl";

import type { Locale } from "~/i18n/routing";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";

import { AnimatedNumber } from "./animated-number";

/** A panel tab's count pill. The final value holds the pill's width while it
 * counts up, so the tabs and their underline never move (owner, 2026-12-24).
 * `className` adds the tab's own colors (the active one's). */
export function TabCount({
  count,
  className,
}: {
  count: number;
  className?: string;
}) {
  const locale = useLocale() as Locale;
  return (
    <span
      className={cn(
        "pill-center bg-muted text-badge-text grid h-[18px] min-w-[18px] rounded-full px-[5px] text-[11px] font-bold tabular-nums md:h-5 md:min-w-5 md:px-1.5 [&>*]:col-start-1 [&>*]:row-start-1",
        className,
      )}
    >
      <span aria-hidden className="invisible">
        {formatNumber(count, locale)}
      </span>
      <AnimatedNumber value={count} className="text-center" />
    </span>
  );
}
