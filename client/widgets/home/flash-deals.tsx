"use client";

import { ArrowRight01Icon, Clock01Icon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { Fragment } from "react";

import { RollingText } from "~/components/rolling-text";
import { Swap } from "~/components/swap";
import { useNow } from "~/hooks/use-now";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatNumber } from "~/lib/numbers";
import type { Deal } from "~/modules/home/types";
import { ProductCard } from "~/modules/products/components/product-card";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

const SHOWN = 4;
const TWO_DIGITS = { minimumIntegerDigits: 2 };

const endOf = (deal: Deal) => Math.floor(Date.parse(deal.saleEndsAt) / 1000);

/** Seconds as the clock's four parts. */
function partsOf(seconds: number) {
  return {
    days: Math.floor(seconds / 86_400),
    hours: Math.floor(seconds / 3600) % 24,
    minutes: Math.floor(seconds / 60) % 60,
    seconds: seconds % 60,
  };
}

/** The curved red band (PRD §4.21). A deal leaves as its time runs out and the
 * next one takes its place; the clock counts to the first one to end. */
export function FlashDeals({ deals }: { deals: Deal[] }) {
  const t = useT();
  const now = useNow();
  const shown = deals
    .filter((deal) => now === null || endOf(deal) > now)
    .slice(0, SHOWN);
  if (shown.length === 0) return null;

  const left =
    now === null ? 0 : Math.max(0, Math.min(...shown.map(endOf)) - now);
  return (
    <section
      aria-label={t("shell.deals")}
      className="relative w-full pt-10 lg:pt-0"
    >
      <Band
        viewBox="0 0 390 290"
        path="M0 2C110 22 280 22 390 2V266C280 290 110 290 0 266Z"
        className="h-[290px] lg:hidden"
      />
      <Band
        viewBox="0 0 1440 400"
        path="M0 4C400 48 1040 48 1440 4V356C1040 400 400 400 0 356Z"
        className="h-[400px] max-lg:hidden"
      />
      <div className="relative mx-auto grid max-w-[1320px] items-start lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-7 lg:px-13 lg:pt-19 lg:pb-8">
        <div className="text-brand-foreground flex items-center gap-1.5 gap-y-2 px-4 pb-4 max-lg:flex-wrap min-[380px]:gap-2.5 md:px-6 lg:flex-col lg:items-start lg:gap-[18px] lg:p-0 lg:pt-10">
          <h2 className="text-xl leading-none font-bold max-lg:whitespace-nowrap lg:w-min lg:text-[34px] lg:leading-[1.05] ltr:tracking-[-0.03em] rtl:lg:leading-[1.3]">
            {t("shell.deals")}
          </h2>
          <Timer left={left} />
          <Link
            href="/deals"
            className="bg-background text-link hover:bg-brand-soft focus-visible:ring-background relative flex h-7 shrink-0 items-center gap-0.5 rounded-full ps-[11px] pe-1.5 text-[13px] font-semibold whitespace-nowrap transition-[background-color,translate] duration-200 outline-none before:absolute before:-inset-2 hover:-translate-y-px focus-visible:ring-2 focus-visible:ring-offset-2 motion-reduce:transition-none max-lg:ms-auto lg:h-9 lg:ps-4 lg:pe-2.5"
          >
            <Ripple />
            {t("categories.seeAll")}
            <span className="sr-only">: {t("shell.deals")}</span>
            <Icon icon={ArrowRight01Icon} size={16} flip />
          </Link>
        </div>
        <div className="max-lg:snap-row min-w-0">
          <Swap
            id={shown.map((deal) => deal.id).join()}
            className="max-lg:w-max"
          >
            <div className="max-lg:px-4 md:max-lg:px-6">
              <ul className="bg-border flex gap-px rounded-2xl p-px lg:grid lg:grid-cols-4 lg:shadow-[0_12px_32px_rgb(15_16_18/0.10)]">
                {shown.map((deal) => (
                  <li
                    key={deal.id}
                    // Snaps the frame, not the card inside it, to the edge.
                    className="group/deal w-[172px] shrink-0 snap-start scroll-ms-px md:max-lg:w-[210px] md:max-lg:scroll-ms-[9px] lg:w-auto"
                  >
                    <ProductCard
                      product={deal}
                      soldPct={deal.soldPct}
                      className="group-first/deal:rounded-s-[15px] group-last/deal:rounded-e-[15px]"
                    />
                  </li>
                ))}
              </ul>
            </div>
          </Swap>
        </div>
      </div>
    </section>
  );
}

function Band({
  viewBox,
  path,
  className,
}: {
  viewBox: string;
  path: string;
  className: string;
}) {
  return (
    <svg
      aria-hidden
      viewBox={viewBox}
      preserveAspectRatio="none"
      className={`text-brand absolute inset-x-0 top-0 w-full ${className}`}
    >
      <path d={path} fill="currentColor" />
    </svg>
  );
}

/** Four boxes on desktop, one pill on phones. Clocks read left to right in
 * every language. */
function Timer({ left }: { left: number }) {
  const t = useT("home");
  const locale = useLocale() as Locale;
  const parts = partsOf(left);
  const two = (n: number) => formatNumber(n, locale, TWO_DIGITS);
  return (
    <div role="timer" aria-label={t("endsIn", parts)}>
      <div
        aria-hidden
        dir="ltr"
        className="flex items-start gap-[5px] max-lg:hidden"
      >
        {(["days", "hours", "minutes", "seconds"] as const).map((unit, i) => (
          <Fragment key={unit}>
            {i > 0 && (
              <span className="grid h-[38px] place-items-center font-bold opacity-70">
                :
              </span>
            )}
            <span className="flex flex-col items-center gap-1">
              <span className="bg-background text-link grid h-[38px] min-w-[38px] place-items-center rounded-lg text-[17px] leading-none font-bold">
                <RollingText text={two(parts[unit])} />
              </span>
              <span className="text-[11px] font-medium opacity-85">
                {t(unit)}
              </span>
            </span>
          </Fragment>
        ))}
      </div>
      <div
        aria-hidden
        className="font-price flex h-7 items-center gap-[5px] rounded-full bg-white/18 px-2.5 text-[13px] leading-none font-bold whitespace-nowrap lg:hidden"
      >
        <Icon icon={Clock01Icon} size={14} />
        {parts.days > 0 && (
          <span>{t("shortDays", { n: formatNumber(parts.days, locale) })}</span>
        )}
        <RollingText
          text={[parts.hours, parts.minutes, parts.seconds].map(two).join(":")}
        />
      </div>
    </div>
  );
}
