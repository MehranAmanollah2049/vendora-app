import { AnimatedNumber } from "~/components/animated-number";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";

import { STARS } from "../params";
import { Stars } from "./stars";

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
const PERCENT = { style: "percent" } as const;

/** The average, and how many gave each number of stars. */
export function RatingSummary({
  avg,
  count,
  stars,
  compact = false,
}: {
  avg: number;
  count: number;
  /** Unknown while loading: empty bars. */
  stars: Record<string, number> | undefined;
  /** Phones: side by side, without the percentages (PRD §12.4). */
  compact?: boolean;
}) {
  const t = useT();
  return (
    <div
      className={cn(
        "flex flex-col gap-3.5",
        compact && "max-md:flex-row max-md:items-center max-md:gap-5",
      )}
    >
      <div
        className={cn(
          "flex items-end gap-2.5",
          compact && "max-md:flex-col max-md:items-start max-md:gap-1",
        )}
      >
        <strong className="font-display text-[44px] leading-none font-bold ltr:tracking-[-0.03em]">
          <AnimatedNumber value={avg} options={ONE_DECIMAL} />
        </strong>
        <div className="flex flex-col gap-1 pb-1">
          <Stars rating={avg} size={16} />
          <span
            className={cn(
              "text-muted-foreground text-[13px]",
              compact && "max-md:text-xs",
            )}
          >
            {t.rich("store.ratings", {
              count,
              n: () => <AnimatedNumber value={count} />,
            })}
          </span>
        </div>
      </div>
      <dl
        className={cn(
          "flex flex-col gap-2",
          compact && "max-md:min-w-0 max-md:flex-1 max-md:gap-1",
        )}
      >
        {STARS.map((n) => {
          const share = count ? (stars?.[n] ?? 0) / count : 0;
          return (
            <div
              key={n}
              className={cn(
                "text-muted-foreground grid grid-cols-[14px_1fr_40px] items-center gap-2.5 text-[13px]",
                compact &&
                  "max-md:grid-cols-[10px_1fr] max-md:gap-2 max-md:text-xs",
              )}
            >
              <dt>
                <span className="sr-only">
                  {t("reviews.stars", { rating: n })}
                </span>
                <span aria-hidden>{t("reviews.number", { n })}</span>
              </dt>
              <dd
                aria-hidden
                className="bg-grouped h-1.5 overflow-hidden rounded-full"
              >
                <span
                  style={{ width: `${share * 100}%` }}
                  className="bg-star block h-full rounded-full transition-[width] duration-500 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
                />
              </dd>
              <dd className={cn("text-end", compact && "max-md:sr-only")}>
                <AnimatedNumber value={share} options={PERCENT} />
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
