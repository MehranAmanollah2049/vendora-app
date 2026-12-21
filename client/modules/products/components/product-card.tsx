"use client";

import { PlusSignIcon, StarIcon } from "@hugeicons/core-free-icons";
import Image from "next/image";
import { useLocale } from "next-intl";
import { memo } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { SaveButton } from "~/modules/lists/components/save-button";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";

import type { ProductCardData } from "../types";
import { CompareButton } from "./compare-button";

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
/** 3400 → "3.4K". */
const COMPACT = {
  notation: "compact",
  maximumFractionDigits: 1,
} as const;
const PERCENT = { style: "percent" } as const;
const LOW_STOCK = 3;

const FRAME = "bg-background @container h-full";
// Under 200px wide (phone rows and grids) everything tightens (PRD §14.5).
const BODY =
  "flex h-full flex-col gap-2.5 p-4 @max-[200px]:gap-2 @max-[200px]:p-3";
const TITLE = "h-10 @max-[200px]:h-9";
const META =
  "flex h-[18px] items-center justify-between gap-2 @max-[200px]:h-4 @max-[200px]:gap-1.5";

/**
 * The one product card (PRD §14.5, board `ProductCard`): the same parts in the
 * same places for every product. Its parent gives the strip or grid, the
 * hairlines and the outer corners. Memoized: a list renders on every filter
 * click, its cards only when they change.
 */
export const ProductCard = memo(function ProductCard({
  product,
  soldPct,
  className,
}: {
  product: ProductCardData;
  /** Flash deals only: the "64% sold" bar, also at 0. */
  soldPct?: number;
  className?: string;
}) {
  const t = useT("product");
  const locale = useLocale() as Locale;
  const { title, brand, rating, colors, stock } = product;
  const colorCount = colors.options.length + colors.more;
  return (
    <article className={cn("card-frame", FRAME, className)}>
      <div className={BODY}>
        <div className="relative aspect-square">
          {product.image && (
            <Image
              src={product.image}
              alt=""
              fill
              sizes="(max-width: 1023px) 160px, 240px"
              draggable={false}
              className="object-contain p-3 @max-[200px]:p-2"
            />
          )}
          {colorCount > 0 && (
            <span
              role="img"
              aria-label={t("colors", { count: colorCount })}
              className="absolute start-0 top-0 flex flex-col items-center gap-1.5 @max-[200px]:gap-[5px]"
            >
              {colors.options.map(({ label, hex }) => (
                <span
                  key={label}
                  className="ring-foreground/18 size-2 rounded-full ring-1 @max-[200px]:size-1.5"
                  style={{ backgroundColor: hex }}
                />
              ))}
              {colors.more > 0 && (
                <Icon
                  icon={PlusSignIcon}
                  size={9}
                  className="text-muted-foreground"
                />
              )}
            </span>
          )}
        </div>
        <h3
          className={cn(
            "line-clamp-2 font-sans text-sm leading-5 font-medium @max-[200px]:text-[13px] @max-[200px]:leading-[18px]",
            TITLE,
          )}
        >
          {/* The link covers the card; the brand and the heart sit above it. */}
          <Link
            href={`/p/${product.id}/${product.slug}`}
            className="outline-none before:absolute before:inset-0"
          >
            {title}
          </Link>
        </h3>
        <div className={cn("text-xs @max-[200px]:text-[11px]", META)}>
          <span className="flex shrink-0 items-center gap-[3px] font-medium">
            <Icon
              icon={StarIcon}
              className="text-star size-[13px] @max-[200px]:size-[11px] [&_path]:fill-current"
            />
            {rating.count === 0 ? (
              t("new")
            ) : (
              <>
                <span aria-hidden>
                  <AnimatedNumber value={rating.avg} options={ONE_DECIMAL} />{" "}
                  <span className="text-faint font-normal">
                    (
                    <AnimatedNumber value={rating.count} options={COMPACT} />)
                  </span>
                </span>
                <span className="sr-only">
                  {t("rating", {
                    rating: formatNumber(rating.avg, locale, ONE_DECIMAL),
                    count: rating.count,
                  })}
                </span>
              </>
            )}
          </span>
          {brand && (
            <Link
              href={`/brands/${brand.slug}`}
              className="bg-muted text-badge-text hover:bg-border focus-visible:ring-ring relative flex h-[18px] min-w-0 items-center rounded-full px-2 text-[11px] font-medium transition-colors duration-200 outline-none before:absolute before:inset-x-0 before:-inset-y-2 focus-visible:ring-2 @max-[200px]:h-4 @max-[200px]:px-1.5"
            >
              <span className="truncate leading-normal">{brand.name}</span>
            </Link>
          )}
        </div>
        <div className="mt-auto flex flex-col">
          <span className="font-price flex h-[18px] items-center gap-[5px]">
            {stock > 0 && product.oldPrice !== null && (
              <>
                <span className="bg-brand text-brand-foreground pill-center h-[18px] rounded-full px-1.5 text-[11px] font-bold @max-[200px]:h-4 @max-[200px]:px-[5px]">
                  <AnimatedNumber
                    value={product.discountPct / 100}
                    options={PERCENT}
                  />
                </span>
                <span className="sr-only">{t("was")}</span>
                <s className="text-faint text-[13px] font-medium @max-[200px]:text-[11px]">
                  <AnimatedNumber value={product.oldPrice} money />
                </s>
              </>
            )}
          </span>
          {/* The quantity shares the price's line only, so both fit a phone. */}
          <span className="flex h-[22px] items-center justify-between gap-1 @max-[200px]:h-5">
            {stock > 0 && (
              <strong className="font-price text-lg leading-none font-extrabold tracking-[-0.01em] @max-[200px]:text-[15px]">
                {product.oldPrice !== null && (
                  <span className="sr-only">{t("now")}</span>
                )}
                <AnimatedNumber value={product.price} money />
              </strong>
            )}
            <span
              className={cn(
                "text-muted-foreground text-xs font-medium whitespace-nowrap @max-[200px]:text-[11px]",
                stock > 0 && stock <= LOW_STOCK && "text-link",
              )}
            >
              {stock > 0
                ? t.rich(stock <= LOW_STOCK ? "onlyLeft" : "inStock", {
                    n: () => <AnimatedNumber value={stock} />,
                  })
                : t("outOfStock")}
            </span>
          </span>
          {soldPct !== undefined && (
            <span className="mt-2 flex items-center gap-2">
              <span
                aria-hidden
                className="bg-border h-[3px] flex-1 overflow-hidden rounded-full"
              >
                <span
                  className="bg-brand block h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none"
                  style={{ width: `${soldPct}%` }}
                />
              </span>
              <span className="text-muted-foreground text-[11px] leading-none whitespace-nowrap">
                {t.rich("sold", {
                  n: () => (
                    <AnimatedNumber value={soldPct / 100} options={PERCENT} />
                  ),
                })}
              </span>
            </span>
          )}
        </div>
      </div>
      <SaveButton
        productId={product.id}
        label={t("save", { title })}
        className="absolute end-1.5 top-1.5 @max-[200px]:end-0 @max-[200px]:top-0"
      />
      {product.category && (
        <CompareButton
          item={product}
          category={product.category}
          className="absolute end-1.5 top-[46px] @max-[200px]:end-0 @max-[200px]:top-9"
        />
      )}
    </article>
  );
});

/** The card's own parts at their own sizes, so the card replaces it in place. */
export function ProductCardSkeleton({
  deal = false,
  className,
}: {
  /** With the "64% sold" bar. */
  deal?: boolean;
  className?: string;
}) {
  return (
    <div aria-hidden className={cn(FRAME, className)}>
      <div className={BODY}>
        <div className="grid aspect-square place-items-center">
          <Skeleton className="size-[78%] rounded-lg" />
        </div>
        <div className={cn("flex flex-col justify-evenly", TITLE)}>
          <Skeleton className="h-3 w-[92%]" />
          <Skeleton className="h-3 w-3/5" />
        </div>
        <div className={META}>
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-4 w-12 rounded-full" />
        </div>
        <div className="mt-auto flex flex-col">
          <span className="h-[18px]" />
          <span className="flex h-[22px] items-center justify-between @max-[200px]:h-5">
            <Skeleton className="h-4 w-18" />
            <Skeleton className="h-3 w-12" />
          </span>
          {deal && (
            <span className="mt-2 flex h-[11px] items-center gap-2">
              <Skeleton className="h-[3px] flex-1" />
              <Skeleton className="h-2.5 w-12" />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
