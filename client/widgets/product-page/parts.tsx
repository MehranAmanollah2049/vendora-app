"use client";

import { ArrowRight01Icon, Store02Icon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import type { ComponentProps } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { RollingText } from "~/components/rolling-text";
import { useNow } from "~/hooks/use-now";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import type { ProductOffer } from "~/modules/products/types";
import { StoreLogo } from "~/modules/stores/components/store-logo";
import { Icon } from "~/ui/icon";

const PERCENT = { style: "percent" } as const;
const TWO_DIGITS = { minimumIntegerDigits: 2 };

export const SELLERS_ID = "sellers";
export const BUY_BOX_ID = "buy-box";
export const ABOUT_ID = "about";
export const SPECS_ID = "specs";
export const HISTORY_ID = "history";
export const REVIEWS_ID = "reviews";
export const QUESTIONS_ID = "questions";
export const SUMMARY_ID = "review-summary";

/** A section of the lower page: under the phone's top bar and the desktop's
 * tabs when a link scrolls to it. */
export const SECTION =
  "flex flex-col gap-3 max-md:border-t-8 max-md:border-muted max-md:p-4 scroll-mt-[calc(52px+env(safe-area-inset-top))] md:scroll-mt-16 md:gap-4 md:pt-2";
export const SECTION_TITLE =
  "text-base font-bold md:text-xl ltr:tracking-[-0.02em]";

/** Glides to a part of the page, unless motion is reduced. */
export function scrollToPart(id: string, block: ScrollLogicalPosition) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document
    .getElementById(id)
    ?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block });
}

/** A link to another part of this page. */
export function ToPart({
  part,
  onClick,
  ...props
}: ComponentProps<"a"> & { part: string }) {
  return (
    <a
      {...props}
      href={`#${part}`}
      onClick={(event) => {
        event.preventDefault();
        scrollToPart(part, "start");
        onClick?.(event);
      }}
    />
  );
}

/** A red inline link's looks (PRD §14.5 "Text links"), with its chevron. */
export const LINK =
  "group/link text-link hover:text-link-hover focus-visible:ring-ring inline-flex shrink-0 items-center gap-0.5 rounded-sm text-[13px] font-medium transition-colors duration-200 outline-none focus-visible:ring-2";
export const LinkChevron = ({ size = 14 }: { size?: number }) => (
  <Icon
    icon={ArrowRight01Icon}
    size={size}
    flip
    className="transition-transform duration-300 group-hover/link:translate-x-[3px] motion-reduce:transition-none rtl:group-hover/link:-translate-x-[3px]"
  />
);

/** Here a seller without a logo is a shop, never initials (PRD §12.4). */
export function SellerLogo({
  store,
  size,
}: {
  store: Pick<ProductOffer["store"], "name" | "logo" | "isPlatform">;
  size: number;
}) {
  if (store.logo || store.isPlatform) {
    return <StoreLogo store={store} size={size} />;
  }
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, borderRadius: size * 0.28 }}
      className="bg-grouped text-ink-hover grid shrink-0 place-items-center"
    >
      <Icon icon={Store02Icon} size={size / 2} />
    </span>
  );
}

/** "Performance Excellent": the store's rating in a word. */
export function Performance({ store }: { store: ProductOffer["store"] }) {
  const t = useT();
  const { avg, count } = store.rating;
  if (count === 0) return t("store.noRatings");
  return t.rich("product.performance", {
    b: () => (
      <span
        className={cn(
          "font-semibold",
          avg >= 3.5 ? "text-like" : "text-foreground",
        )}
      >
        {t(`reviews.labels.${Math.round(avg)}`)}
      </span>
    ),
  });
}

/** The discount pill beside the old price. */
export function OldPrice({
  offer,
  className,
  pillClassName,
}: {
  offer: ProductOffer;
  className?: string;
  pillClassName: string;
}) {
  const t = useT("product");
  if (offer.oldPrice === null) return null;
  return (
    <span className={cn("font-price flex items-center", className)}>
      <span
        className={cn(
          "bg-brand text-brand-foreground pill-center rounded-full font-bold",
          pillClassName,
        )}
      >
        <AnimatedNumber value={offer.discountPct / 100} options={PERCENT} />
      </span>
      <span className="sr-only">{t("was")}</span>
      <s className="text-faint font-medium">
        <AnimatedNumber value={offer.oldPrice} money />
      </s>
    </span>
  );
}

/** "04:12:37"; more than a day is more hours. Empty until React runs. */
export function DealTimer({ endsAt }: { endsAt: string }) {
  const locale = useLocale() as Locale;
  const now = useNow();
  if (now === null) return null;
  const left = Math.max(0, Math.ceil(Date.parse(endsAt) / 1000) - now);
  const text = [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60]
    .map((n) => formatNumber(n, locale, TWO_DIGITS))
    .join(":");
  return <RollingText text={text} />;
}
