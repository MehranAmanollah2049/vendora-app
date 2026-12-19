"use client";

import { useState } from "react";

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

/** Product cards sharing their hairlines (PRD §14.5): 2, 3 or 4 in a row.
 * With `more`, it ends in a row of skeletons the next products replace. */
export function ProductGrid({
  products,
  more,
}: {
  products: ProductCardData[];
  more: boolean;
}) {
  // Those that were there first come in with the grid, not one by one.
  const [first] = useState(products.length);
  const count = products.length;
  return (
    <ul className={GRID}>
      {products.map((product, i) => (
        <li
          key={product.id}
          className={cn(
            "min-w-0",
            i >= first &&
              "animate-in fade-in duration-500 motion-reduce:animate-none",
          )}
        >
          <ProductCard
            product={product}
            className={cn(cornersOf(i, count, more))}
          />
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
              LAYOUTS.map(
                ({ columns, show }) => i < tailOf(count, columns, more) && show,
              ),
            )}
          >
            {more ? (
              <ProductCardSkeleton className={corners} />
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
export function ProductGridSkeleton() {
  return (
    <div className={GRID}>
      {Array.from({ length: 12 }, (_, i) => (
        <ProductCardSkeleton key={i} className={cn(cornersOf(i, 12, false))} />
      ))}
    </div>
  );
}
