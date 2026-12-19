"use client";

import { useState } from "react";

import { SeeAll } from "~/components/slider";
import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import { useT } from "~/i18n/use-t";
import type { BestSellers as Row } from "~/modules/home/types";
import { ProductCard } from "~/modules/products/components/product-card";
import { Button } from "~/ui/button";

/** Phones show 2 × 2, tablets 4 in a row, desktops 5: each card's outer
 * corners. */
const CORNERS = [
  "max-md:rounded-ss-[13px] md:rounded-s-[11px]",
  "max-md:rounded-se-[13px]",
  "max-md:rounded-es-[13px]",
  "max-md:rounded-ee-[13px] md:max-lg:rounded-e-[11px]",
  "rounded-e-[11px]",
];

/** "Best sellers": the whole shop's, or one main category's (desktop). */
export function BestSellers({ rows }: { rows: Row[] }) {
  const t = useT();
  const hydrated = useHydrated();
  const [picked, setPicked] = useState("");
  const slugOf = (row: Row) => row.category?.slug ?? "";
  const row = rows.find((r) => slugOf(r) === picked) ?? rows[0];
  if (!row) return null;
  const title = t("shell.bestSellers");
  const path = row.category ? `/categories/${row.category.slug}` : "/products";
  return (
    <section
      aria-label={title}
      className="mx-auto flex w-full max-w-[1320px] flex-col gap-3 px-4 md:gap-4 md:px-6"
    >
      <div className="flex items-center gap-4 md:gap-5">
        <h2 className="shrink-0 text-lg font-bold md:text-xl ltr:tracking-[-0.02em]">
          {title}
        </h2>
        <div
          role="group"
          aria-label={title}
          className="flex min-w-0 gap-2 max-md:hidden"
        >
          {rows.map((r) => (
            <Button
              key={slugOf(r)}
              variant="option"
              size="sm"
              aria-pressed={r === row}
              disabled={!hydrated}
              onClick={() => setPicked(slugOf(r))}
              className="rounded-full px-3.5 aria-pressed:shadow-[inset_0_0_0_1px_var(--color-foreground)] data-disabled:no-underline"
            >
              {r.category?.name ?? t("home.all")}
            </Button>
          ))}
        </div>
        <span className="ms-auto">
          <SeeAll href={`${path}?sort=best-selling`} title={title} />
        </span>
      </div>
      <Swap id={slugOf(row)}>
        <ul className="bg-border grid grid-cols-2 gap-px rounded-[14px] p-px md:grid-cols-4 md:rounded-xl lg:grid-cols-5">
          {row.products.map((product, i) => (
            <li
              key={product.id}
              className={i === 4 ? "min-w-0 max-lg:hidden" : "min-w-0"}
            >
              <ProductCard product={product} className={CORNERS[i]} />
            </li>
          ))}
        </ul>
      </Swap>
    </section>
  );
}
