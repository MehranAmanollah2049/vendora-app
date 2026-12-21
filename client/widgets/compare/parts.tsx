"use client";

import { StarIcon } from "@hugeicons/core-free-icons";
import { motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useLocale } from "next-intl";
import type { ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { StatusBadge } from "~/components/status-badge";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { compact, formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import type { CompareRow } from "~/modules/products/compare";
import type { ComparedProduct, ProductSpec } from "~/modules/products/types";
import { Icon } from "~/ui/icon";
import { SpecValue } from "~/widgets/product-page/key-features";

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 };

export type CompareGroup = { name: string; rows: CompareRow[] };

/** Slides over when a column or a row leaves. */
export function Slide({
  on,
  className,
  children,
}: {
  /** Slides only when this changes; by default whenever it moves. */
  on?: string;
  className?: string;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      layout={reduce ? false : "position"}
      layoutDependency={on}
      transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function Photo({
  product: { image },
  className,
}: {
  product: ComparedProduct;
  className?: string;
}) {
  return (
    <span className={cn("relative block", className)}>
      {image && (
        <Image
          src={image}
          alt=""
          fill
          sizes="240px"
          className="object-contain p-2"
        />
      )}
    </span>
  );
}

/** 3412 → "3.4K". */
export const Reviews = ({ value }: { value: number }) => (
  <AnimatedNumber value={value} options={compact(value, 1000)} />
);

/** "★ 4.7 (3.4K)", or `count` in words. */
export function Score({
  product: { rating },
  count,
  className,
}: {
  product: ComparedProduct;
  count?: ReactNode;
  className?: string;
}) {
  const t = useT("product");
  const locale = useLocale() as Locale;
  return (
    <span className={cn("flex items-center gap-1", className)}>
      <Icon
        icon={StarIcon}
        size={13}
        className="text-star shrink-0 [&_path]:fill-current"
      />
      {rating.count === 0 ? (
        t("new")
      ) : (
        <>
          <span aria-hidden className="flex items-center gap-1">
            <span className="text-foreground font-medium">
              <AnimatedNumber value={rating.avg} options={ONE_DECIMAL} />
            </span>
            <span className="text-faint">
              ({count ?? <Reviews value={rating.count} />})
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
  );
}

export function Price({
  product: { price, oldPrice, stock },
  className,
}: {
  product: ComparedProduct;
  className?: string;
}) {
  const t = useT("product");
  if (stock === 0) {
    return (
      <span className="text-muted-foreground text-sm font-medium">
        {t("outOfStock")}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "font-price flex flex-wrap items-baseline gap-x-2 leading-tight",
        className,
      )}
    >
      {oldPrice !== null && <span className="sr-only">{t("now")}</span>}
      <strong className="font-extrabold">
        <AnimatedNumber value={price} money />
      </strong>
      {oldPrice !== null && (
        <>
          <span className="sr-only">{t("was")}</span>
          <s className="text-faint text-xs font-medium">
            <AnimatedNumber value={oldPrice} money />
          </s>
        </>
      )}
    </span>
  );
}

/** The number of sellers is a row of its own ("4 stores"). */
/** What "Add to cart" puts in; none when it is sold out. */
export const offerOf = ({ offerId, price, stock }: ComparedProduct) =>
  // A cached page may not have the id yet.
  offerId && stock > 0 ? { id: offerId, price } : undefined;

export const SELLERS = "sellers";

export function Value({ spec }: { spec: ProductSpec | null }) {
  const t = useT("compare");
  if (!spec) return <span className="text-faint">—</span>;
  if (spec.key === SELLERS && spec.type === "number") {
    return t.rich("stores", {
      count: spec.value,
      n: () => <AnimatedNumber value={spec.value} />,
    });
  }
  return <SpecValue spec={spec} />;
}

/** The outlined green "• Best". */
export function BestTag() {
  const t = useT("compare");
  return (
    <StatusBadge tone="ok" size="sm" className="border-best-line text-best">
      {t("best")}
    </StatusBadge>
  );
}

/** "a, b and c". Browsers lack Kurdish lists and would join with "and":
 * Persian, with the same comma and "و", stands in. */
export function useList(options?: Intl.ListFormatOptions) {
  const locale = useLocale();
  return new Intl.ListFormat(locale === "ckb" ? "fa" : locale, options);
}

/** "Same on all 3: Refresh rate, Storage"; `null` when nothing is. */
export function useSameText() {
  const t = useT("compare");
  const list = useList({ type: "unit", style: "short" });
  return (rows: CompareRow[]) => {
    const same = rows.filter((row) => row.same);
    return same.length === 0
      ? null
      : t.rich("sameList", {
          n: () => <AnimatedNumber value={same[0]!.specs.length} />,
          // As it is written: "5G" keeps its digit.
          names: () => list.format(same.map((row) => row.name)),
        });
  };
}
