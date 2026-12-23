"use client";

import {
  ArrowUpRight01Icon,
  MoneyReceive01Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";

import { AnimatedNumber } from "~/components/animated-number";
import { LoadingNumber } from "~/components/loading-number";
import { LoadingText } from "~/components/loading-text";
import { SELLER_NAV } from "~/config/nav";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { useSellerSummary } from "~/modules/seller/queries";
import type { SellerSummary } from "~/modules/seller/types";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/ui/tooltip";

/** "★ 4.6 · 12 ratings", or "New store · no ratings yet". */
export function useStoreRating() {
  const t = useT("seller");
  const locale = useLocale() as Locale;
  return (store: SellerSummary["store"]) =>
    store.rating.count === 0
      ? t("newStore")
      : t("rating", {
          avg: formatNumber(store.rating.avg, locale, {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          }),
          count: store.rating.count,
        });
}

/** The store's public page. */
export const storeHref = (store: SellerSummary["store"] | undefined) =>
  store ? `/stores/${store.slug}` : "/stores";

/** Withdraw, on the black balance strip and card. With nothing available it
 * says why instead (PRD §14.5). It opens the dialog on Earnings: `onClick`
 * there, a link to it elsewhere. */
export function WithdrawButton({
  className,
  onClick,
}: {
  className: string;
  onClick?: () => void;
}) {
  const t = useT("seller");
  const available = useSellerSummary().data?.balance.available;
  const label = (
    <>
      <Ripple />
      <Icon icon={MoneyReceive01Icon} size={16} />
      {t("withdraw")}
    </>
  );
  if (available && onClick) {
    return (
      <button type="button" onClick={onClick} className={className}>
        {label}
      </button>
    );
  }
  if (available) {
    return (
      <Link
        href={`${SELLER_NAV.earnings.href}?withdraw=1`}
        className={className}
      >
        {label}
      </Link>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger
        render={<span />}
        aria-disabled
        tabIndex={0}
        className={cn(className, "cursor-not-allowed opacity-40")}
      >
        {label}
      </TooltipTrigger>
      <TooltipContent>{t("nothingToWithdraw")}</TooltipContent>
    </Tooltip>
  );
}

/** The balance in the strip and the card, counting up once it's here. */
export function Available({ onDark = true }: { onDark?: boolean }) {
  return (
    <LoadingNumber
      value={useSellerSummary().data?.balance.available}
      money
      onDark={onDark}
    />
  );
}

/** "$34.00 pending until delivery". */
export function PendingLine() {
  const t = useT("seller");
  const pending = useSellerSummary().data?.balance.pending;
  return (
    <span className="text-faint text-[13px]">
      {pending === undefined ? (
        <LoadingText
          text={undefined}
          className="w-40 [--skeleton-shine:rgb(255_255_255/0.2)] [--skeleton:rgb(255_255_255/0.12)]"
        />
      ) : (
        t.rich("pendingUntil", {
          n: () => <AnimatedNumber value={pending} money />,
        })
      )}
    </span>
  );
}

export const VIEW_STORE_ICON = ArrowUpRight01Icon;
