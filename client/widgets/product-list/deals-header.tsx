"use client";

import { AnimatedNumber } from "~/components/animated-number";
import { Collapse } from "~/components/collapse";
import { useNow } from "~/hooks/use-now";
import { useT } from "~/i18n/use-t";
import { ClockBoxes, partsOf } from "~/modules/products/components/deal-clock";
import type { DealsSummary } from "~/modules/products/types";

/** A sale that ends within them is a flash deal. */
const DAYS = 7;
const PERCENT = { style: "percent" } as const;
const PILL =
  "inline-flex h-7 items-center rounded-full bg-white/16 px-2.5 text-xs leading-none font-medium md:h-8 md:px-3 md:text-[13px]";

/** The flat red band above the flash deals (PRD §12.11, boards `Deals` and
 * `MobileDeals`). Without `deals` they are still loading: the numbers' room is
 * kept; `null` when they couldn't be loaded. */
export function DealsHeader({ deals }: { deals?: DealsSummary | null }) {
  const t = useT();
  const some = deals === undefined || (deals !== null && deals.total > 0);
  return (
    <section
      aria-label={t("shell.deals")}
      className="bg-brand text-brand-foreground flex flex-col rounded-2xl px-4 py-[18px] md:flex-row md:items-center md:gap-8 md:rounded-[20px] md:px-9 md:py-8"
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <h1 className="text-[26px] leading-[1.02] font-bold md:text-[40px] ltr:tracking-[-0.03em] rtl:leading-[1.3]">
          {t("shell.deals")}
        </h1>
        <p className="mt-2.5 max-w-[520px] text-[13px] leading-normal text-white/90 md:text-[15px]">
          {t("deals.text", { days: DAYS })}
        </p>
        <Collapse show={some}>
          <div className="flex flex-wrap gap-2 pt-3 md:pt-4">
            {deals ? (
              <>
                <span className={PILL}>
                  <span>
                    {t.rich("deals.count", {
                      count: deals.total,
                      n: () => (
                        <AnimatedNumber
                          value={deals.total}
                          className="font-bold"
                        />
                      ),
                    })}
                  </span>
                </span>
                <span className={PILL}>
                  <span>
                    {t.rich("deals.upTo", {
                      n: () => (
                        <AnimatedNumber
                          value={deals.maxDiscountPct / 100}
                          options={PERCENT}
                          className="font-bold"
                        />
                      ),
                    })}
                  </span>
                </span>
              </>
            ) : (
              <>
                <span aria-hidden className={`${PILL} w-20`} />
                <span aria-hidden className={`${PILL} w-28`} />
              </>
            )}
          </div>
        </Collapse>
      </div>
      <Collapse show={some}>
        <NextEnd endsAt={deals?.nextEndsAt ?? null} />
      </Collapse>
    </section>
  );
}

function NextEnd({ endsAt }: { endsAt: string | null }) {
  const t = useT();
  const now = useNow();
  const left =
    now === null || !endsAt
      ? 0
      : Math.max(0, Math.floor(Date.parse(endsAt) / 1000) - now);
  return (
    <div className="flex items-center justify-between gap-2.5 pt-3.5 md:flex-col md:items-start md:pt-0">
      <span className="text-[13px] font-medium text-white/90">
        {t("deals.next")}
      </span>
      <div role="timer" aria-label={t("home.endsIn", partsOf(left))}>
        <ClockBoxes
          left={left}
          className="gap-1.5"
          boxClassName="font-price h-[30px] min-w-[30px] rounded-lg text-[15px] font-extrabold md:h-10 md:min-w-10 md:rounded-[10px] md:text-lg"
          colonClassName="h-[30px] md:h-10"
          unitClassName="text-[10px] md:text-[11px]"
        />
      </div>
    </div>
  );
}
