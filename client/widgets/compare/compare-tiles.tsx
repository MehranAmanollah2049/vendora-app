"use client";

import { Cancel01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import type { CSSProperties } from "react";

import { Collapse } from "~/components/collapse";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import type { ComparedProduct } from "~/modules/products/types";
import { Icon } from "~/ui/icon";

import {
  Photo,
  Price,
  Score,
  Slide,
  useSameText,
  Value,
  type CompareGroup,
} from "./parts";

const GRID = "grid grid-cols-[repeat(var(--n),minmax(0,1fr))] gap-2";
const TILE =
  "bg-muted flex min-h-12 items-center rounded-xl p-3 text-sm leading-[1.3] font-semibold wrap-anywhere";

/** Phones: the products pinned above soft grey tiles on the same 8px grid
 * (PRD §12.12, board `MobileCompare`). Never table borders. */
export function CompareTiles({
  products,
  groups,
  onlyDifferences,
  onRemove,
}: {
  products: ComparedProduct[];
  groups: CompareGroup[];
  onlyDifferences: boolean;
  onRemove: (id: string) => void;
}) {
  const t = useT("compare");
  const sameText = useSameText();
  const count = products.length;
  return (
    <div style={{ "--n": count } as CSSProperties}>
      <ul
        className={cn(
          GRID,
          "bg-background border-border sticky top-[calc(53px+env(safe-area-inset-top))] z-20 border-b px-4 py-3 shadow-[0_8px_16px_-14px_rgb(15_16_18/.3)]",
        )}
      >
        {products.map((product) => (
          <li key={product.id} className="min-w-0">
            <Slide className="relative flex flex-col gap-2">
              <Photo product={product} className="bg-muted h-18 rounded-xl" />
              <button
                type="button"
                aria-label={t("remove", { title: product.title })}
                onClick={() => onRemove(product.id)}
                className="text-muted-foreground bg-background focus-visible:ring-ring absolute end-1 top-1 grid size-7 place-items-center rounded-lg shadow-[0_1px_2px_rgb(15_16_18/.08)] outline-none before:absolute before:-inset-2 focus-visible:ring-2"
              >
                <Icon icon={Cancel01Icon} size={14} />
              </button>
              <Link
                href={`/p/${product.id}/${product.slug}`}
                className="focus-visible:ring-ring line-clamp-2 min-h-[34px] rounded-sm text-[12.5px] leading-[17px] font-semibold outline-none focus-visible:ring-2"
              >
                {product.title}
              </Link>
              <Score
                product={product}
                className="text-muted-foreground text-[11.5px]"
              />
              <Price product={product} className="flex-col text-[14.5px]" />
            </Slide>
          </li>
        ))}
      </ul>
      {groups.map(({ name, rows }, i) => {
        const same = sameText(rows);
        return (
          <section
            key={name}
            aria-label={name}
            className={cn(
              "border-muted px-4 pt-[18px] pb-5",
              i > 0 && "border-t-8",
            )}
          >
            <h2 className="text-base font-bold">{name}</h2>
            {rows.map((row) => (
              // The box clips: room for the badge over a tile's corner.
              <div key={row.key} className="-me-2">
                <Collapse show={!onlyDifferences || !row.same}>
                  <div className="pe-2 pt-4">
                    <h3 className="text-muted-foreground ms-0.5 mb-2 font-sans text-xs font-medium">
                      {row.name}
                    </h3>
                    {row.same ? (
                      <div className={cn(TILE, "justify-between gap-2")}>
                        <span>
                          <Value spec={row.specs[0]!} />
                        </span>
                        <span className="bg-background text-muted-foreground pill-center h-[22px] shrink-0 rounded-full px-2 text-[11px] font-medium">
                          {t("sameOnAll", { count })}
                        </span>
                      </div>
                    ) : (
                      <div className={GRID}>
                        {products.map((product, i) => (
                          <Slide
                            key={product.id}
                            className={cn(
                              TILE,
                              "relative",
                              row.best[i] &&
                                "bg-best-soft text-best-strong shadow-[inset_0_0_0_1px_var(--color-best-line)]",
                            )}
                          >
                            <span>
                              <Value spec={row.specs[i]!} />
                            </span>
                            {row.best[i] && (
                              <span
                                role="img"
                                aria-label={t("best")}
                                className="bg-good ring-background animate-in zoom-in-0 absolute -end-1.5 -top-1.5 grid size-5 place-items-center rounded-full text-white ring-2 duration-300 motion-reduce:animate-none"
                              >
                                <Icon icon={Tick02Icon} size={12} />
                              </span>
                            )}
                          </Slide>
                        ))}
                      </div>
                    )}
                  </div>
                </Collapse>
              </div>
            ))}
            <Collapse show={onlyDifferences && same !== null}>
              <p className="text-faint flex items-start gap-1.5 pt-3.5 text-xs leading-[1.45]">
                <Icon
                  icon={Tick02Icon}
                  size={14}
                  className="text-good mt-px shrink-0"
                />
                {same}
              </p>
            </Collapse>
          </section>
        );
      })}
    </div>
  );
}
