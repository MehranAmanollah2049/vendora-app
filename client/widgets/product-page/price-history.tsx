"use client";

import {
  AlertCircleIcon,
  ChartLineData02Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import {
  useEffect,
  useId,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import { dirOf, type Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDayMonth } from "~/lib/dates";
import { formatMoney } from "~/lib/money";
import { startProgress } from "~/lib/progress";
import { cn } from "~/lib/utils";
import {
  HEIGHT,
  priceSpots,
  priceTicks,
  smoothLine,
  WIDTH,
} from "~/modules/products/price-chart";
import {
  PRICE_RANGES,
  usePriceHistory,
  type PriceRange,
} from "~/modules/products/queries";
import type { PricePoint, ProductVariant } from "~/modules/products/types";
import { Button } from "~/ui/button";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { useFilterText } from "~/widgets/product-list/use-filter-text";

import { HISTORY_ID, SECTION, SECTION_TITLE } from "./parts";

const CHANGE = {
  style: "percent",
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
} as const;
const STATS =
  "border-border grid grid-cols-3 rounded-[14px] border md:grid-cols-4";
const STAT =
  "border-border flex min-w-0 flex-col gap-1 px-3 py-2.5 not-first:border-s md:px-4 md:py-3";
const PLOT = "h-[150px] md:h-[200px]";

/** The variant's lowest price over the last months (PRD §12.4). */
export function PriceHistory({
  productId,
  variant,
}: {
  productId: string;
  variant: ProductVariant;
}) {
  const t = useT();
  const hydrated = useHydrated();
  const [range, setRange] = useState<PriceRange>(90);
  const query = usePriceHistory(productId, variant, range);
  const { data: points, isPlaceholderData, isError, isFetching } = query;
  useEffect(
    () => (isPlaceholderData ? startProgress() : undefined),
    [isPlaceholderData],
  );
  const drawn = points !== undefined && points.length > 1;
  return (
    <section id={HISTORY_ID} className={cn(SECTION, "order-5 md:order-none")}>
      <div className="flex gap-3 max-md:flex-col md:items-center md:justify-between">
        <h2 className={SECTION_TITLE}>{t("product.priceHistory")}</h2>
        <div
          role="group"
          aria-label={t("product.range")}
          className="max-md:bg-muted flex gap-1 max-md:rounded-lg max-md:p-[3px] md:gap-2"
        >
          {PRICE_RANGES.map((days) => (
            <button
              key={days}
              type="button"
              disabled={!hydrated}
              aria-pressed={days === range}
              onClick={() => setRange(days)}
              className="text-muted-foreground disabled:text-faint focus-visible:ring-ring max-md:aria-pressed:bg-background md:aria-pressed:bg-muted md:aria-pressed:text-link max-md:aria-pressed:text-foreground hover:text-foreground relative h-[30px] rounded-md text-[13px] font-medium transition-[background-color,color,box-shadow] duration-200 outline-none before:absolute before:inset-x-0 before:-inset-y-2 focus-visible:ring-2 max-md:flex-1 max-md:aria-pressed:shadow-[0_1px_3px_rgb(15_16_18/0.1)] md:rounded-lg md:px-[11px] md:font-semibold"
            >
              <Ripple />
              {t("product.lastDays", { count: days })}
            </button>
          ))}
        </div>
      </div>
      <Swap
        id={drawn ? "chart" : points ? "none" : isError ? "error" : "loading"}
        className="flex flex-col gap-3 md:gap-4"
      >
        {drawn ? (
          <>
            <Stats points={points} onSale={variant.offers.length > 0} />
            <Chart
              // Another line starts without the old one's mark.
              key={`${points[0]!.day}:${points.length}:${points.at(-1)!.price}`}
              points={points}
              onSale={variant.offers.length > 0}
            />
          </>
        ) : points ? (
          <EmptyState
            icon={ChartLineData02Icon}
            title={t("product.noHistory")}
            description={t("product.noHistoryText")}
          />
        ) : isError ? (
          <EmptyState
            icon={AlertCircleIcon}
            title={t("product.historyFailed")}
            action={
              <Button
                variant="secondary"
                loading={isFetching}
                onClick={() => void query.refetch()}
              >
                {t("auth.code.retry")}
              </Button>
            }
          />
        ) : (
          <HistorySkeleton />
        )}
      </Swap>
    </section>
  );
}

/** "Dec 12"; the last day of something on sale is "Today". */
function useDay(points: PricePoint[], onSale: boolean) {
  const t = useT("product");
  const locale = useLocale() as Locale;
  return (point: PricePoint) =>
    onSale && point === points.at(-1)
      ? t("today")
      : formatDayMonth(point.day, locale, "UTC");
}

type ChartProps = {
  /** At least two. */
  points: PricePoint[];
  /** The last point is today's price. */
  onSale: boolean;
};

function Stats({ points, onSale }: ChartProps) {
  const t = useT("product");
  const dayOf = useDay(points, onSale);
  const [first, last] = [points[0]!, points.at(-1)!];
  const lowest = points.reduce((a, b) => (b.price < a.price ? b : a));
  const highest = points.reduce((a, b) => (b.price > a.price ? b : a));
  const change = (last.price - first.price) / first.price;
  return (
    <dl className={STATS}>
      <Stat
        label={t(onSale ? "today" : "lastPrice")}
        note={onSale ? undefined : dayOf(last)}
      >
        <AnimatedNumber value={last.price} money />
      </Stat>
      <Stat label={t("lowest")} note={dayOf(lowest)} good>
        <AnimatedNumber value={lowest.price} money />
      </Stat>
      <Stat label={t("highest")} note={dayOf(highest)}>
        <AnimatedNumber value={highest.price} money />
      </Stat>
      <Stat
        label={t("change")}
        note={t("since", { date: dayOf(first) })}
        good={change < 0}
        className="max-md:hidden"
      >
        <AnimatedNumber value={change} options={CHANGE} />
      </Stat>
    </dl>
  );
}

const Stat = ({
  label,
  note,
  good = false,
  className,
  children,
}: {
  label: string;
  note?: string;
  good?: boolean;
  className?: string;
  children: ReactNode;
}) => (
  <div className={cn(STAT, className)}>
    <dt className="text-muted-foreground text-xs">{label}</dt>
    <dd className="flex flex-wrap items-baseline gap-x-1.5">
      <span
        className={cn(
          "font-price text-[15px] font-extrabold transition-colors duration-200 md:text-lg",
          good && "text-like",
        )}
      >
        {children}
      </span>
      {note && <span className="text-faint text-xs font-medium">{note}</span>}
    </dd>
  </div>
);

/** A mouse, a finger or the arrow keys mark a day. Time runs from left to
 * right in every language. */
function Chart({ points, onSale }: ChartProps) {
  const t = useT("product");
  const locale = useLocale() as Locale;
  const dir = dirOf(locale);
  const { money } = useFilterText();
  const gradient = useId();
  const dayOf = useDay(points, onSale);
  const [marked, setMarked] = useState<number | null>(null);

  const ticks = priceTicks(points.map((p) => p.price));
  const spots = priceSpots(points, ticks);
  const line = smoothLine(spots);
  const last = points.length - 1;
  const at = marked ?? last;
  const [point, spot] = [points[at]!, spots[at]!];
  const left = `${(spot.x / WIDTH) * 100}%`;
  const top = `${(spot.y / HEIGHT) * 100}%`;
  const price = formatMoney(point.price, locale);
  const middle = new Date(
    (Date.parse(points[0]!.day) + Date.parse(points[last]!.day)) / 2,
  ).toISOString();

  const mark = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * WIDTH;
    const gap = (i: number) => Math.abs(spots[i]!.x - x);
    setMarked(spots.reduce((best, _, i) => (gap(i) < gap(best) ? i : best), 0));
  };
  const move = (event: KeyboardEvent) => {
    const to = {
      ArrowLeft: at - 1,
      ArrowDown: at - 1,
      ArrowRight: at + 1,
      ArrowUp: at + 1,
      Home: 0,
      End: last,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    setMarked(Math.min(last, Math.max(0, to)));
  };
  return (
    <div dir="ltr" className="pe-12 pt-2 select-none md:pe-14">
      <div
        role="slider"
        tabIndex={0}
        aria-label={t("chart", {
          from: dayOf(points[0]!),
          to: dayOf(points[last]!),
        })}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={at}
        aria-valuetext={`${dayOf(point)}: ${price}`}
        onPointerDown={mark}
        onPointerMove={mark}
        // A finger that is lifted leaves its mark to be read.
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") setMarked(null);
        }}
        onBlur={() => setMarked(null)}
        onKeyDown={move}
        className={cn(
          "focus-visible:ring-ring relative cursor-crosshair touch-pan-y rounded-sm outline-none [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-offset-4",
          PLOT,
        )}
      >
        {ticks.map((tick, i) => (
          <div
            key={tick}
            style={{ top: `${(i / (ticks.length - 1)) * 100}%` }}
            className="border-badge-border absolute inset-x-0 border-t border-dashed"
          >
            <span
              dir={dir}
              className="text-faint absolute start-full ms-2.5 -translate-y-1/2 text-[11px] whitespace-nowrap tabular-nums rtl:start-auto rtl:end-full rtl:ms-0 rtl:me-2.5"
            >
              {money(tick)}
            </span>
          </div>
        ))}
        <svg
          aria-hidden
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="none"
          className="price-draw absolute inset-0 size-full overflow-visible"
        >
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--brand)" stopOpacity="0.16" />
              <stop offset="1" stopColor="var(--brand)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d={`${line}L${WIDTH} ${HEIGHT}L0 ${HEIGHT}Z`}
            fill={`url(#${gradient})`}
          />
          <path
            d={line}
            fill="none"
            stroke="var(--brand)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {marked !== null && (
          <div
            aria-hidden
            style={{ left }}
            className="border-faint/50 pointer-events-none absolute inset-y-0 border-s transition-[left] duration-150 motion-reduce:transition-none"
          />
        )}
        <span
          aria-hidden
          style={{ left, top }}
          className="pointer-events-none absolute -m-[5px] size-2.5 transition-[left,top] duration-150 motion-reduce:transition-none"
        >
          {marked === null && onSale && (
            <span className="bg-brand/25 absolute inset-0 animate-ping rounded-full motion-reduce:animate-none" />
          )}
          <span className="bg-brand ring-background absolute inset-0 rounded-full shadow-[0_1px_4px_rgb(15_16_18/0.25)] ring-[2.5px]" />
        </span>
        {marked !== null && (
          <div
            aria-hidden
            style={{
              left,
              top,
              // Inside the chart at both ends; under a price near the top.
              translate: `${(-spot.x / WIDTH) * 100}% ${spot.y > HEIGHT * 0.45 ? "calc(-100% - 12px)" : "14px"}`,
            }}
            className="bg-foreground text-background pointer-events-none absolute z-2 flex flex-col gap-0.5 rounded-lg px-2.5 py-2 whitespace-nowrap shadow-[0_8px_20px_-6px_rgb(15_16_18/0.35)] transition-[left,top,translate] duration-150 motion-reduce:transition-none"
          >
            <span dir={dir} className="text-background/70 text-[11px]">
              {dayOf(point)}
            </span>
            <strong dir={dir} className="font-price text-sm font-extrabold">
              {price}
            </strong>
          </div>
        )}
      </div>
      <div
        aria-hidden
        className="text-faint mt-2.5 flex justify-between text-[11px] *:whitespace-nowrap"
      >
        <span dir={dir}>{dayOf(points[0]!)}</span>
        <span dir={dir}>{formatDayMonth(middle, locale, "UTC")}</span>
        <span dir={dir}>{dayOf(points[last]!)}</span>
      </div>
    </div>
  );
}

/** The numbers and the chart at their own sizes. */
const HistorySkeleton = () => (
  <>
    <div aria-hidden className={STATS}>
      {[1, 2, 3, 4].map((n) => (
        <div key={n} className={cn(STAT, n === 4 && "max-md:hidden")}>
          <Skeleton className="my-0.5 h-3 w-12" />
          <Skeleton className="my-1 h-4 w-20 max-w-full md:h-5" />
        </div>
      ))}
    </div>
    <div aria-hidden className="pt-2">
      <Skeleton className={cn("w-full rounded-lg", PLOT)} />
      <div className="mt-2.5 flex h-[16.5px] items-center justify-between">
        <Skeleton className="h-2.5 w-10" />
        <Skeleton className="h-2.5 w-10" />
      </div>
    </div>
  </>
);
