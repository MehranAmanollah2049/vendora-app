"use client";

import { useState } from "react";

import { SeeAll } from "~/components/slider";
import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import { useT } from "~/i18n/use-t";
import type { BestSellers as Row } from "~/modules/home/types";
import { ProductStrip } from "~/modules/products/components/product-strip";
import { Button } from "~/ui/button";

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
        <ProductStrip products={row.products} />
      </Swap>
    </section>
  );
}
