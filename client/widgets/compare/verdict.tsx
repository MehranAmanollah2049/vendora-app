"use client";

import { MinusSignIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Fragment } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { AddToCart } from "~/modules/cart/components/add-to-cart";
import {
  verdictOf,
  type CompareRow,
  type Lead,
} from "~/modules/products/compare";
import type { ComparedProduct } from "~/modules/products/types";
import { Icon } from "~/ui/icon";

import { offerOf, Photo, Price, Reviews, Score, Slide, useList } from "./parts";

const BADGE: Record<Lead, string> = {
  rating: "text-link border-link/25",
  price: "text-best border-best-line",
  sales: "text-sales border-sales/25",
  specs: "text-specs border-specs/25",
};

/** "Apple iPhone 17" → "iPhone 17". */
const shortName = ({ title, brand }: ComparedProduct) =>
  brand && title.startsWith(`${brand.name} `)
    ? title.slice(brand.name.length + 1)
    : title;

/** "Which one should you buy?" (PRD §12.12): who leads in what, and why. */
export function Verdict({
  products,
  rows,
}: {
  products: ComparedProduct[];
  rows: CompareRow[];
}) {
  const t = useT("compare");
  const verdict = verdictOf(products, rows);
  const list = useList();
  const sentences = products.flatMap((product, i) => {
    const { leads } = verdict[i]!;
    if (leads.length === 0) return [];
    const reasons = list.format(leads.map((lead) => t(`leads.${lead}.why`)));
    return (
      <Fragment key={product.id}>
        {/* The name as it is written: "iPhone 17" keeps its digits. */}
        {t.rich("sentence", {
          name: () => <bdi>{shortName(product)}</bdi>,
          reasons,
        })}{" "}
      </Fragment>
    );
  });
  return (
    <section
      aria-labelledby="verdict"
      className="max-md:border-muted flex flex-col gap-3.5 max-md:border-t-8 max-md:px-4 max-md:pt-[18px] md:gap-4 md:pt-8 md:pb-2 xl:grid xl:grid-cols-[200px_minmax(0,1fr)] xl:px-4"
    >
      <div className="flex flex-col gap-2">
        <h2
          id="verdict"
          className="text-lg leading-tight font-bold md:text-xl ltr:tracking-[-0.02em]"
        >
          {t("verdict")}
        </h2>
        {sentences.length > 0 && (
          <p className="text-badge-text text-sm leading-[1.55]">{sentences}</p>
        )}
        <small className="text-faint text-xs leading-[1.45]">
          {t("basedOn")}
        </small>
      </div>
      {/* Cards share 3 lines (name, facts, price), so each part is level across
          the row. */}
      <ul
        className={cn(
          // One column per product, so the row is always full.
          "grid gap-3 md:grid-cols-2 md:gap-4",
          products.length === 3 && "lg:grid-cols-3",
          // Four have no room for the price and its button before this.
          products.length === 4 && "min-[85.5rem]:grid-cols-4",
        )}
      >
        {products.map((product, i) => {
          const { leads, wins } = verdict[i]!;
          return (
            <li
              key={product.id}
              className="md:row-span-3 md:grid md:grid-rows-subgrid"
            >
              <Slide className="border-border flex flex-col gap-3 rounded-2xl border p-4 md:row-span-3 md:grid md:grid-rows-subgrid">
                <div className="flex items-center gap-2.5">
                  <Photo
                    product={product}
                    className="bg-muted size-11 shrink-0 rounded-lg"
                  />
                  <strong className="line-clamp-2 text-[15px] leading-5 font-semibold">
                    {shortName(product)}
                  </strong>
                </div>
                <div className="flex flex-col gap-3 max-md:contents">
                  <div className="text-muted-foreground flex flex-col gap-1 text-[13px]">
                    <Score
                      product={product}
                      count={t.rich("reviews", {
                        count: product.rating.count,
                        n: () => <Reviews value={product.rating.count} />,
                      })}
                    />
                    <span>
                      {t.rich("bought", {
                        count: product.sales30d,
                        n: () => <AnimatedNumber value={product.sales30d} />,
                      })}
                    </span>
                    {wins > 0 && (
                      <span>
                        {t.rich("wins", {
                          count: wins,
                          n: () => <AnimatedNumber value={wins} />,
                        })}
                      </span>
                    )}
                  </div>
                  {/* On top on phones; in a row of cards that would leave a hole
                      above those that lead in nothing. */}
                  {leads.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 max-md:order-first">
                      {leads.map((lead) => (
                        <span
                          key={lead}
                          className={cn(
                            "pill-center h-6 gap-1.5 rounded-full border px-[9px] text-xs font-semibold whitespace-nowrap",
                            BADGE[lead],
                            // Two fit on one line of a narrow card.
                            leads.length > 1 &&
                              "md:gap-1 md:px-[7px] md:text-[11px]",
                          )}
                        >
                          <span
                            aria-hidden
                            className="size-1.5 rounded-full bg-current"
                          />
                          {t(`leads.${lead}.badge`)}
                        </span>
                      ))}
                    </div>
                  )}
                  {(product.pros.length > 0 || product.con) && (
                    <ul className="border-muted flex flex-col gap-1.5 border-t pt-3 text-[13.5px]">
                      {product.pros.map((pro) => (
                        <li key={pro} className="flex items-start gap-2">
                          <Icon
                            icon={Tick02Icon}
                            size={16}
                            className="text-good mt-0.5 shrink-0"
                          />
                          <span className="sr-only">{t("pro")}</span>
                          {pro}
                        </li>
                      ))}
                      {product.con && (
                        <li className="text-muted-foreground flex items-start gap-2">
                          <Icon
                            icon={MinusSignIcon}
                            size={16}
                            className="text-faint mt-0.5 shrink-0"
                          />
                          <span className="sr-only">{t("con")}</span>
                          {product.con}
                        </li>
                      )}
                    </ul>
                  )}
                </div>
                <div className="flex items-center justify-between gap-1.5 pt-1 md:self-end">
                  <Price
                    product={{ ...product, oldPrice: null }}
                    className="text-lg rtl:md:text-base"
                  />
                  <AddToCart
                    offer={offerOf(product)}
                    name={product.title}
                    compact
                    className="min-w-[108px] shrink-0 md:h-10"
                    buttonClassName="px-[18px] text-[13.5px] md:px-3"
                  />
                </div>
              </Slide>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
