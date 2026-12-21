"use client";

import { MinusSignIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";

import { AnimatedNumber } from "~/components/animated-number";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import {
  verdictOf,
  type CompareRow,
  type Lead,
} from "~/modules/products/compare";
import type { ComparedProduct } from "~/modules/products/types";
import { Icon } from "~/ui/icon";
import { AddToCart } from "~/widgets/product-page/buy-box";

import { Photo, Price, Score, Slide } from "./parts";

const BADGE: Record<Lead, string> = {
  rating: "text-link border-link/25",
  price: "text-best border-best-line",
  sales: "text-progress border-progress/25",
  specs: "text-specs border-specs/25",
};

/** "Which one should you buy?" (PRD §12.12): who leads in what, and why. */
export function Verdict({
  products,
  rows,
}: {
  products: ComparedProduct[];
  rows: CompareRow[];
}) {
  const t = useT("compare");
  const locale = useLocale();
  const verdict = verdictOf(products, rows);
  const list = new Intl.ListFormat(locale);
  const sentences = products.flatMap(({ title }, i) => {
    const { leads } = verdict[i]!;
    if (leads.length === 0) return [];
    const reasons = list.format(leads.map((lead) => t(`leads.${lead}.why`)));
    return t("sentence", { title, reasons });
  });
  return (
    <section
      aria-labelledby="verdict"
      className="max-md:border-muted flex flex-col gap-3.5 max-md:border-t-8 max-md:px-4 max-md:pt-4 md:gap-4 md:pt-4 xl:grid xl:grid-cols-[200px_minmax(0,1fr)] xl:px-4"
    >
      <div className="flex flex-col gap-2">
        <h2
          id="verdict"
          className="text-lg leading-tight font-bold md:text-xl ltr:tracking-[-0.02em]"
        >
          {t("verdict")}
        </h2>
        {sentences.length > 0 && (
          <p className="text-badge-text text-sm leading-[1.55]">
            {sentences.join(" ")}
          </p>
        )}
        <small className="text-faint text-xs leading-[1.45]">
          {t("basedOn")}
        </small>
      </div>
      <ul className="grid gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-4">
        {products.map((product, i) => {
          const { leads, wins } = verdict[i]!;
          return (
            <li key={product.id}>
              <Slide className="border-border flex h-full flex-col gap-3 rounded-2xl border p-4">
                {/* On phones, nothing to say takes no room. */}
                <div
                  className={cn(
                    "flex min-h-6 flex-wrap content-start gap-1.5",
                    leads.length === 0 && "max-md:hidden",
                  )}
                >
                  {leads.map((lead) => (
                    <span
                      key={lead}
                      className={cn(
                        "pill-center h-6 gap-1.5 rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap",
                        BADGE[lead],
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
                <div className="flex items-center gap-2.5">
                  <Photo
                    product={product}
                    className="bg-muted size-11 shrink-0 rounded-lg"
                  />
                  <strong className="line-clamp-2 text-[15px] leading-5 font-semibold">
                    {product.title}
                  </strong>
                </div>
                <div className="text-muted-foreground flex flex-col gap-1 text-[13px]">
                  <Score
                    product={product}
                    count={t.rich("reviews", {
                      count: product.rating.count,
                      n: () => <AnimatedNumber value={product.rating.count} />,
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
                {(product.pros.length > 0 || product.con) && (
                  <ul className="border-muted flex flex-col gap-1.5 border-t pt-3 text-sm md:text-[13px]">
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
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Price product={product} className="text-lg" />
                  <AddToCart className="max-md:h-11 md:h-10 md:px-3.5 md:text-[13px]" />
                </div>
              </Slide>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
