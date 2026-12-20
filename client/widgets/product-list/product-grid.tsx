"use client";

import { useDeferredValue } from "react";

import {
  ProductCard,
  ProductCardSkeleton,
} from "~/modules/products/components/product-card";
import type { ProductCardData } from "~/modules/products/types";
import { cn } from "~/lib/utils";

const GRID =
  "bg-border grid grid-cols-2 gap-px rounded-xl p-px lg:grid-cols-3 xl:grid-cols-4";

/** Per number of columns: how a cell is shown only there, and the grid's
 * outer corners there (top start, top end, bottom start, bottom end). */
const LAYOUTS = [
  {
    columns: 2,
    show: "max-lg:block",
    corners: [
      "max-lg:rounded-ss-[11px]",
      "max-lg:rounded-se-[11px]",
      "max-lg:rounded-es-[11px]",
      "max-lg:rounded-ee-[11px]",
    ],
  },
  {
    columns: 3,
    show: "lg:max-xl:block",
    corners: [
      "lg:max-xl:rounded-ss-[11px]",
      "lg:max-xl:rounded-se-[11px]",
      "lg:max-xl:rounded-es-[11px]",
      "lg:max-xl:rounded-ee-[11px]",
    ],
  },
  {
    columns: 4,
    show: "xl:block",
    corners: [
      "xl:rounded-ss-[11px]",
      "xl:rounded-se-[11px]",
      "xl:rounded-es-[11px]",
      "xl:rounded-ee-[11px]",
    ],
  },
] as const;
const MAX_COLUMNS = 4;
/** Cards a screen shows before scrolling. */
const FIRST_CARDS = 8;

/** Cells after the last product: the rest of its row, or a whole row of
 * skeletons when more is coming. */
const tailOf = (products: number, columns: number, more: boolean) =>
  (columns - (products % columns)) % columns || (more ? columns : 0);

function cornersOf(cell: number, products: number, more: boolean) {
  return LAYOUTS.flatMap(({ columns, corners }) => {
    const cells = products + tailOf(products, columns, more);
    return corners.filter(
      (_, i) => cell === [0, columns - 1, cells - columns, cells - 1][i],
    );
  });
}

/** As tall as a card: its photo is square, the rest has a fixed height; a
 * deal has the "64% sold" bar too. */
const CardSpace = ({
  deal,
  className,
}: {
  deal: boolean;
  className?: string;
}) => (
  <div className={cn("bg-background @container h-full", className)}>
    <div className="pb-[calc(100%+128px)] @max-[200px]:pb-[calc(100%+114px)]" />
    {deal && <div className="h-[19px]" />}
  </div>
);

/** Product cards sharing their hairlines (PRD §14.5): 2, 3 or 4 in a row.
 * With `more`, it ends in a row of skeletons the next products replace. */
export function ProductGrid({
  products,
  more,
  loading,
}: {
  products: ProductCardData[];
  more: boolean;
  /** They are on their way: the skeletons shimmer only now, as that repaints
   * them at every frame. */
  loading: boolean;
}) {
  const count = products.length;
  const deals = products[0]?.soldPct !== undefined;
  // New results show their first cards at once; those further down are drawn
  // after that, in small steps that leave the animations their frames.
  const drawn = new Set(useDeferredValue(products));
  return (
    <ul className={GRID}>
      {products.map((product, i) => (
        <li key={product.id} className="min-w-0">
          {i < FIRST_CARDS || drawn.has(product) ? (
            <ProductCard
              product={product}
              soldPct={product.soldPct}
              className={cn(cornersOf(i, count, more))}
            />
          ) : (
            <CardSpace deal={deals} className={cn(cornersOf(i, count, more))} />
          )}
        </li>
      ))}
      {Array.from({ length: MAX_COLUMNS }, (_, i) => {
        const corners = cn(cornersOf(count + i, count, more));
        return (
          <li
            key={`tail-${i}`}
            aria-hidden
            className={cn(
              "hidden min-w-0",
              !loading && "[&_[data-slot=skeleton]]:animate-none",
              LAYOUTS.map(
                ({ columns, show }) => i < tailOf(count, columns, more) && show,
              ),
            )}
          >
            {more ? (
              <ProductCardSkeleton deal={deals} className={corners} />
            ) : (
              <div className={cn("bg-background h-full", corners)} />
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Before the first answer: 12 cards fill every number of columns. */
export function ProductGridSkeleton({ deals = false }: { deals?: boolean }) {
  return (
    <div className={GRID}>
      {Array.from({ length: 12 }, (_, i) => (
        <ProductCardSkeleton
          key={i}
          deal={deals}
          className={cn(cornersOf(i, 12, false))}
        />
      ))}
    </div>
  );
}
