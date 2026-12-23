"use client";

import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";

import { LoadingText } from "~/components/loading-text";
import { LogoMark } from "~/components/logo";
import { ACCOUNT_NAV, SELLER_GROUPS, SELLER_NAV } from "~/config/nav";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { useSellerSummary } from "~/modules/seller/queries";
import { StoreLogo } from "~/modules/stores/components/store-logo";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { CountBadge } from "~/widgets/account-shell/count-badge";
import { BackButton } from "~/widgets/phone-bars/back-button";
import { useSellerBadges } from "~/widgets/seller-shell/seller-sidebar";
import {
  Available,
  PendingLine,
  storeHref,
  useStoreRating,
  WithdrawButton,
} from "~/widgets/seller-shell/store-head";

import { GROUP, GROUP_TITLE } from "../account/account-home";

const ROW =
  "bg-background hover:bg-muted focus-visible:ring-ring relative flex min-h-[50px] w-full items-center gap-3 px-3.5 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset";
const CHEVRON = (
  <Icon
    icon={ArrowRight01Icon}
    size={18}
    flip
    className="text-faint shrink-0"
  />
);

/**
 * The phone seller menu (PRD §12.7, board `MobileSeller`), iPhone-Settings
 * style like the account home: the store, the black Available card with
 * Withdraw, the pages in groups, and the way back to the account.
 */
export function SellerHome() {
  const t = useT("seller");
  const store = useSellerSummary().data?.store;
  const rating = useStoreRating();
  const badges = useSellerBadges();

  return (
    <div data-grouped className="flex flex-1 flex-col pb-6">
      <div className="bg-background border-border sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)]">
        <div className="flex h-14 items-center gap-1 px-2">
          <BackButton href={ACCOUNT_NAV.overview.href} />
          <h1 className="min-w-0 flex-1 truncate text-[17px] font-bold">
            {t("title")}
          </h1>
        </div>
      </div>

      <Link
        href={storeHref(store)}
        className="bg-background hover:bg-muted focus-visible:ring-ring relative mx-4 mt-3 flex items-center gap-3.5 overflow-hidden rounded-2xl p-3.5 transition-colors duration-200 outline-none focus-visible:ring-2"
      >
        <Ripple />
        {store ? (
          <StoreLogo store={{ ...store, isPlatform: false }} size={52} />
        ) : (
          <span className="skeleton size-[52px] shrink-0 rounded-[15px]" />
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-display truncate text-[17px] font-bold">
            <LoadingText text={store?.name} className="w-28" />
          </span>
          <span className="text-muted-foreground truncate text-[13px]">
            <LoadingText
              text={store && t("ratingAndStore", { rating: rating(store) })}
              className="w-44"
            />
          </span>
        </span>
        {CHEVRON}
      </Link>

      <section
        aria-label={t("availableToWithdraw")}
        className="bg-foreground text-background mx-4 mt-3 flex flex-col gap-5 rounded-2xl p-[18px]"
      >
        <div className="text-faint flex items-center justify-between gap-3 text-sm font-medium">
          <span className="flex items-center gap-2">
            <Icon icon={Wallet01Icon} size={18} />
            {t("availableToWithdraw")}
          </span>
          <LogoMark size={28} />
        </div>
        <p className="flex flex-col gap-2">
          <strong className="font-price text-[30px] leading-none font-extrabold ltr:tracking-[-0.02em]">
            <Available />
          </strong>
          <PendingLine />
        </p>
        <div>
          <WithdrawButton className="bg-background text-foreground hover:bg-muted focus-visible:ring-background focus-visible:ring-offset-foreground relative inline-flex h-10 items-center gap-1.5 overflow-hidden rounded-[10px] px-4 text-sm font-semibold transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-offset-2" />
        </div>
      </section>

      {Object.entries(SELLER_GROUPS).map(([group, pages]) => (
        <section key={group}>
          <h2 className={GROUP_TITLE}>
            {t(`groups.${group as keyof typeof SELLER_GROUPS}`)}
          </h2>
          <div className={GROUP}>
            {pages.map((key) => (
              <Link key={key} href={SELLER_NAV[key].href} className={ROW}>
                <Ripple />
                <span className="bg-foreground text-background grid size-[30px] shrink-0 place-items-center rounded-md">
                  <Icon icon={SELLER_NAV[key].icon} size={18} />
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {t(`nav.${key}`)}
                </span>
                {key in badges && (
                  <CountBadge
                    count={badges[key] ?? 0}
                    className="h-[22px] min-w-[22px] px-[7px] text-xs"
                  />
                )}
                {CHEVRON}
              </Link>
            ))}
          </div>
        </section>
      ))}

      <div className={cn(GROUP, "mt-6")}>
        <Link href={ACCOUNT_NAV.overview.href} className={ROW}>
          <Ripple />
          <span className="bg-foreground text-background grid size-[30px] shrink-0 place-items-center rounded-md">
            <Icon icon={ArrowLeft01Icon} size={18} flip />
          </span>
          <span className="min-w-0 flex-1 truncate">{t("backToAccount")}</span>
          {CHEVRON}
        </Link>
      </div>
    </div>
  );
}
