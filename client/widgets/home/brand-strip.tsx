"use client";

import Image from "next/image";

import { SliderSection } from "~/components/slider";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import type { FeaturedBrand } from "~/modules/home/types";

/** "Featured brands": their logos (the name without one), muted until hover. */
export function BrandStrip({ brands }: { brands: FeaturedBrand[] }) {
  return (
    <SliderSection
      title={useT("home")("brands")}
      seeAll="/brands"
      perView={8}
      total={brands.length}
      className="max-md:gap-1"
      // Room for the hover lift and the focus ring.
      viewportClassName="md:-my-1 md:py-1"
      // Logos carry their own space; names need more.
      trackClassName={
        brands.every((b) => b.logo) ? "max-md:gap-4" : "max-md:gap-10"
      }
      slides={brands.map(({ slug, name, logo }) => (
        <li
          key={slug}
          className="shrink-0 snap-start md:w-1/5 lg:w-1/6 xl:w-1/8"
        >
          <Link
            href={`/brands/${slug}`}
            draggable={false}
            className="font-display text-ink-hover focus-visible:ring-ring grid h-11 place-items-center rounded-lg text-[17px] font-bold whitespace-nowrap opacity-60 transition-[opacity,translate] duration-250 ease-[cubic-bezier(.2,.8,.2,1)] outline-none hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-inset motion-reduce:transition-none md:h-13 md:text-[21px] md:opacity-55 md:hover:-translate-y-0.5 motion-reduce:md:hover:translate-none ltr:tracking-[-0.02em]"
          >
            {logo ? (
              <Image
                src={logo}
                alt={name}
                // The logo sits in the middle third of its square: show that band.
                width={480}
                height={480}
                draggable={false}
                className="aspect-3/1 w-33 object-cover md:h-full md:w-auto"
              />
            ) : (
              name
            )}
          </Link>
        </li>
      ))}
    />
  );
}
