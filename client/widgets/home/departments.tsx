"use client";

import Image from "next/image";

import { SeeAll, SliderSection } from "~/components/slider";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import type { Department } from "~/modules/home/types";

/** "Shop by department": a card per top category with 4 photo tiles. */
export function Departments({ departments }: { departments: Department[] }) {
  const t = useT("home");
  return (
    <SliderSection
      title={t("departments")}
      seeAll="/categories"
      perView={4}
      total={departments.length}
      trackClassName="gap-3 md:gap-4"
      slides={departments.map(({ slug, name, tiles }) => (
        <li
          key={slug}
          className="border-border flex w-68 shrink-0 snap-start flex-col gap-3 rounded-2xl border p-4 md:w-[calc((100%-32px)/3)] md:gap-4 md:rounded-xl md:p-5 lg:w-[calc((100%-48px)/4)]"
        >
          <div className="flex items-center gap-2 md:gap-3">
            <h3 className="min-w-0 flex-1 truncate text-[15px] font-bold md:text-base ltr:tracking-[-0.02em]">
              {name}
            </h3>
            <SeeAll
              href={`/categories/${slug}`}
              title={name}
              className="max-md:text-link"
            >
              {t("explore")}
            </SeeAll>
          </div>
          <ul className="grid grid-cols-2 gap-2 md:gap-x-3 md:gap-y-4">
            {tiles.map((tile) => (
              <li key={tile.slug} className="min-w-0">
                <Link
                  href={`/categories/${tile.slug}`}
                  className="group/tile focus-visible:ring-ring flex flex-col gap-1 rounded-lg outline-none focus-visible:ring-2 md:gap-2"
                >
                  <span className="group-hover/tile:bg-muted relative aspect-square rounded-lg transition-colors duration-200">
                    <Image
                      src={tile.image}
                      alt=""
                      fill
                      sizes="140px"
                      draggable={false}
                      className="object-contain p-3"
                    />
                  </span>
                  <span className="truncate text-center text-xs font-medium md:text-[13px] md:font-normal">
                    {tile.slug === slug ? t("allOf", { name }) : tile.name}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </li>
      ))}
    />
  );
}
