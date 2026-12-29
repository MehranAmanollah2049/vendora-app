"use client";

import Image from "next/image";

import { AnimatedNumber } from "~/components/animated-number";
import { compact } from "~/lib/numbers";
import { SliderSection } from "~/components/slider";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import type { FeaturedCategory } from "~/modules/home/types";

const EASE = "ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none";

/** "Shop by category": photos standing in low boxes, rising above them. */
export function CategoryStrip({
  categories,
}: {
  categories: FeaturedCategory[];
}) {
  const t = useT("home");
  return (
    <SliderSection
      title={t("categories")}
      seeAll="/categories"
      perView={6}
      total={categories.length}
      className="md:gap-2"
      // Room for the hover shadow, which the sliding track would clip.
      viewportClassName="md:-mx-2 md:-mb-6 md:px-2 md:pb-6"
      trackClassName="gap-7 md:gap-5"
      slides={categories.map(({ slug, name, image, productCount }) => (
        <li
          key={slug}
          className="w-22 shrink-0 snap-start md:w-[calc((100%-60px)/4)] lg:w-[calc((100%-100px)/6)]"
        >
          <Link
            href={`/categories/${slug}`}
            className="group/cat focus-visible:ring-ring flex flex-col gap-2 rounded-2xl outline-none focus-visible:ring-2 md:gap-2.5"
          >
            <span className="relative h-[90px] md:h-32">
              <span
                className={`border-border group-hover/cat:border-brand group-hover/cat:bg-brand-soft/50 group-focus-visible/cat:border-brand absolute inset-x-0 bottom-0 h-12 rounded-[14px] border transition-[border-color,background-color,box-shadow] duration-300 group-hover/cat:shadow-[0_8px_20px_rgb(214_31_58/0.08)] md:h-16 md:rounded-2xl ${EASE}`}
              />
              <Image
                src={image}
                alt=""
                width={108}
                height={108}
                draggable={false}
                className={`absolute inset-x-0 bottom-2 mx-auto size-20 object-contain transition-[translate,scale,filter] duration-400 group-hover/cat:-translate-y-2.5 group-hover/cat:scale-106 group-hover/cat:drop-shadow-[0_12px_10px_rgb(15_16_18/0.14)] motion-reduce:translate-none motion-reduce:scale-none md:bottom-2.5 md:size-27 ${EASE}`}
              />
            </span>
            <span className="flex items-center gap-1.5 text-[13px] font-semibold md:gap-[7px] md:text-sm">
              <span
                aria-hidden
                className={`bg-ink-hover group-hover/cat:bg-brand h-[5px] w-[5px] shrink-0 rounded-full transition-[width,background-color] duration-300 group-hover/cat:w-4 ${EASE}`}
              />
              <span className="group-hover/cat:text-link truncate transition-colors duration-300">
                {name}
              </span>
            </span>
            <span className="text-link bg-brand-soft group-hover/cat:bg-brand group-hover/cat:text-brand-foreground flex h-[18px] items-center self-start rounded-sm px-[7px] text-[11px] font-medium whitespace-nowrap transition-colors duration-300 md:h-5 md:px-2">
              <span>
                {t.rich("products", {
                  count: productCount,
                  n: () => (
                    <AnimatedNumber
                      value={productCount}
                      options={compact(productCount, 1000)}
                    />
                  ),
                })}
              </span>
            </span>
          </Link>
        </li>
      ))}
    />
  );
}
