"use client";

import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";

import { LoadingText } from "~/components/loading-text";
import {
  ACCOUNT_NAV,
  SELLER_NAV,
  SELLER_SIDEBAR,
  sellerPageOf,
  type SellerPage,
} from "~/config/nav";
import { Link, usePathname } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { useSellerSummary } from "~/modules/seller/queries";
import { StoreLogo } from "~/modules/stores/components/store-logo";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { CountBadge } from "~/widgets/account-shell/count-badge";

import {
  Available,
  storeHref,
  useStoreRating,
  VIEW_STORE_ICON,
  WithdrawButton,
} from "./store-head";

const ITEM =
  "group/item hover:bg-muted hover:text-foreground focus-visible:ring-ring text-badge-text relative flex h-11 w-full items-center gap-3 rounded-[10px] px-3 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset";

/** The badges of the seller nav, from the summary. */
export function useSellerBadges(): Partial<Record<SellerPage, number>> {
  const badges = useSellerSummary().data?.badges;
  return {
    shipments: badges?.shipments ?? 0,
    offers: badges?.offers ?? 0,
    products: badges?.products ?? 0,
  };
}

/** The desktop seller sidebar (PRD §12.7, board `Seller`): the store, the
 * black Available + Withdraw strip, the pages with their badges, and the way
 * back to the account. */
export function SellerSidebar({ className }: { className?: string }) {
  const t = useT("seller");
  const current = sellerPageOf(usePathname());
  const store = useSellerSummary().data?.store;
  const rating = useStoreRating();
  const badges = useSellerBadges();

  return (
    <aside
      aria-label={t("menu")}
      className={cn(
        "border-border bg-background below-header-6 sticky overflow-hidden rounded-2xl border",
        className,
      )}
    >
      <div className="flex items-center gap-3 ps-5 pe-4 pt-5 pb-4">
        {store ? (
          <StoreLogo store={{ ...store, isPlatform: false }} size={48} />
        ) : (
          <span className="skeleton size-12 shrink-0 rounded-[13px]" />
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[15px] font-semibold">
            <LoadingText text={store?.name} className="w-24" />
          </span>
          <span className="text-muted-foreground truncate text-[13px]">
            <LoadingText text={store && rating(store)} className="w-32" />
          </span>
        </span>
        <Link
          href={storeHref(store)}
          aria-label={t("viewStore")}
          className={buttonVariants({
            variant: "icon",
            className: "text-muted-foreground hover:text-foreground size-9",
          })}
        >
          <Ripple />
          <Icon icon={VIEW_STORE_ICON} size={18} flip />
        </Link>
      </div>

      <div className="bg-foreground text-background mx-3 mb-3 flex items-center justify-between gap-3 rounded-xl py-3.5 ps-4 pe-3.5">
        <p className="flex flex-col gap-1">
          <span className="text-faint text-xs">{t("available")}</span>
          <strong className="font-price text-lg leading-none font-extrabold">
            <Available />
          </strong>
        </p>
        <WithdrawButton className="focus-visible:ring-background relative flex h-8 items-center gap-1.5 overflow-hidden rounded-lg bg-white/14 px-3 text-[13px] font-semibold transition-colors duration-200 outline-none hover:bg-white/24 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-current" />
      </div>

      <nav
        aria-label={t("pages")}
        className="border-border flex flex-col gap-0.5 border-t p-2"
      >
        {SELLER_SIDEBAR.map((key) => (
          <Link
            key={key}
            href={key === "dashboard" ? "/seller" : SELLER_NAV[key].href}
            aria-current={key === current ? "page" : undefined}
            className={cn(
              ITEM,
              "aria-[current]:bg-muted aria-[current]:text-foreground aria-[current]:font-semibold",
              // The red mark at the start of the current page.
              "before:bg-brand before:absolute before:-start-2 before:top-2.5 before:bottom-2.5 before:w-[3px] before:scale-y-0 before:rounded-e-[3px] before:transition-transform before:duration-200 aria-[current]:before:scale-y-100",
            )}
          >
            <Ripple />
            <Icon
              icon={SELLER_NAV[key].icon}
              size={20}
              className="text-muted-foreground group-hover/item:text-foreground group-aria-[current]/item:text-foreground shrink-0 transition-colors duration-200"
            />
            <span className="min-w-0 flex-1 truncate">{t(`nav.${key}`)}</span>
            {key in badges && <CountBadge count={badges[key] ?? 0} />}
          </Link>
        ))}
      </nav>
      <div className="border-border border-t p-2">
        <Link href={ACCOUNT_NAV.overview.href} className={ITEM}>
          <Ripple />
          <Icon
            icon={ArrowLeft01Icon}
            size={20}
            flip
            className="text-muted-foreground shrink-0"
          />
          {t("backToAccount")}
        </Link>
      </div>
    </aside>
  );
}
