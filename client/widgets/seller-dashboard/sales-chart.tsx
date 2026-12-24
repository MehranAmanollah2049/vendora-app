"use client";

import { useLocale } from "next-intl";
import { useEffect, useState } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDayMonth } from "~/lib/dates";
import { formatMoney } from "~/lib/money";
import { cn } from "~/lib/utils";
import type { SellerDashboard } from "~/modules/seller/types";

/** Y-axis steps are whole $250s (cents). */
const STEP = 25_000;
const WHOLE = { maximumFractionDigits: 0, minimumFractionDigits: 0 };

/** The top of the y axis: the best day, rounded up to a step. */
export const topOf = (chart: SellerDashboard["chart"]) =>
  Math.ceil(Math.max(0, ...chart.map((d) => d.sales)) / STEP) * STEP || STEP;

/**
 * The daily sales bars (PRD §12.7, board `SellerDashboard`): a $ grid, a bar
 * per day that turns red on hover, focus or tap, and one tooltip that glides
 * to it. Bars grow from the baseline when the chart opens. `chart` is
 * missing while loading: a skeleton of the axis and bars.
 */
export function SalesChart({
  chart,
  emptyText,
}: {
  chart: SellerDashboard["chart"] | undefined;
  /** Under "No sales yet"; the seller's line by default. */
  emptyText?: string;
}) {
  const t = useT("seller.dashboard");
  const locale = useLocale() as Locale;
  const [grown, setGrown] = useState(false);
  const [on, setOn] = useState<number | null>(null);
  // A frame at the baseline first, so the bars have somewhere to grow from.
  useEffect(() => {
    if (!chart) return;
    const frame = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(frame);
  }, [chart]);

  if (!chart) return <ChartSkeleton />;
  const days = chart;
  const top = topOf(days);
  const empty = days.every((d) => d.sales === 0);
  const day = on === null ? undefined : days[on];
  const n = days.length;
  const label = (date: string) => formatDayMonth(date, locale, "UTC");
  const tip = (d: SellerDashboard["chart"][number]) =>
    d.sales === 0
      ? t("noSalesDay")
      : t("barTip", { amount: formatMoney(d.sales, locale), count: d.orders });

  return (
    <div className="grid h-[200px] grid-cols-[auto_minmax(0,1fr)] gap-2.5 pt-2 md:h-[260px]">
      <div
        aria-hidden
        className="font-price text-faint flex flex-col justify-between pb-[26px] text-end text-xs font-medium"
      >
        {[3, 2, 1, 0].map((k) => (
          <span
            key={k}
            className="-translate-y-1/2 leading-none last:translate-y-1/2"
          >
            <AnimatedNumber value={(top * k) / 3} money options={WHOLE} />
          </span>
        ))}
      </div>
      <div className="relative min-w-0" onPointerLeave={() => setOn(null)}>
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 bottom-[26px] flex flex-col justify-between"
        >
          {[0, 1, 2, 3].map((k) => (
            <i key={k} className="bg-muted last:bg-border block h-px" />
          ))}
        </div>
        {empty && (
          <span className="pointer-events-none absolute inset-0 z-[1] flex flex-col items-center justify-center gap-0.5 pb-[26px] text-center">
            <b className="text-sm font-semibold">{t("noSales")}</b>
            <small className="text-muted-foreground text-[13px]">
              {emptyText ?? t("chartEmptyText")}
            </small>
          </span>
        )}
        <div className="absolute inset-0 flex items-stretch gap-0.5">
          {days.map((d, i) => (
            <button
              key={d.date}
              type="button"
              aria-label={`${label(d.date)}: ${tip(d)}`}
              onPointerEnter={() => setOn(i)}
              onFocus={() => setOn(i)}
              onBlur={() => setOn(null)}
              onClick={() => setOn(i)}
              className="group/bar relative flex min-w-0 flex-1 flex-col justify-end pb-[26px] outline-none"
            >
              <span
                style={{ height: grown ? `${(d.sales / top) * 100}%` : 0 }}
                className={cn(
                  "mx-auto block min-h-0.5 w-[62%] max-w-[22px] transition-[height,background-color] duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none",
                  d.sales
                    ? "bg-foreground rounded-t-[4px]"
                    : "bg-border rounded-[2px]",
                  on === i && (d.sales ? "bg-brand" : "bg-faint"),
                )}
              />
              {(n <= 7 || i % 7 === 2 || i === n - 1) && (
                <span
                  className={cn(
                    "text-faint absolute bottom-0 left-1/2 h-[18px] -translate-x-1/2 text-[11px] whitespace-nowrap transition-colors duration-200",
                    on === i && "text-foreground",
                  )}
                >
                  {label(d.date)}
                </span>
              )}
            </button>
          ))}
        </div>
        {/* One tooltip for every bar: it glides to the one pointed at. Edge
            bars anchor it inward so it never leaves the chart. */}
        <div
          role="tooltip"
          aria-hidden
          style={
            on === null
              ? undefined
              : on < n * 0.3
                ? { insetInlineStart: `${(on / n) * 100}%` }
                : on >= n * 0.7
                  ? { insetInlineEnd: `${((n - on - 1) / n) * 100}%` }
                  : { insetInlineStart: `${((on + 0.5) / n) * 100}%` }
          }
          className={cn(
            "bg-foreground text-background pointer-events-none absolute bottom-[calc(100%-22px)] z-[2] flex origin-bottom flex-col gap-0.5 rounded-lg px-2.5 py-2 text-xs font-medium whitespace-nowrap transition-[scale,inset-inline-start,inset-inline-end] duration-200 motion-reduce:transition-none",
            on === null ? "scale-0" : "scale-100",
            on !== null &&
              on >= n * 0.3 &&
              on < n * 0.7 &&
              "-translate-x-1/2 rtl:translate-x-1/2",
          )}
        >
          {day && (
            <>
              <b className="text-faint font-semibold">{label(day.date)}</b>
              {tip(day)}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Bar heights of the loading chart, in % of its height. */
const SKELETON_BARS = [38, 62, 45, 80, 52, 70, 34, 58, 74, 48, 66, 40, 56, 84];

function ChartSkeleton() {
  return (
    <div
      aria-hidden
      className="grid h-[200px] grid-cols-[auto_minmax(0,1fr)] gap-2.5 pt-2 md:h-[260px]"
    >
      <div className="flex flex-col justify-between pb-[26px]">
        {[0, 1, 2, 3].map((k) => (
          <span key={k} className="skeleton h-3 w-9 rounded-md" />
        ))}
      </div>
      <div className="flex items-stretch gap-0.5 pb-[26px]">
        {SKELETON_BARS.map((h, i) => (
          <span key={i} className="flex flex-1 items-end justify-center">
            <span
              style={{ height: `${h}%` }}
              className="skeleton block w-[62%] max-w-[22px] rounded-t-[4px]"
            />
          </span>
        ))}
      </div>
    </div>
  );
}
