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
      // Desktop: each as wide as its logo, one gap between them. Phones: 3.5
      // slots a screen, so the cut one says the row scrolls.
      trackClassName="md:gap-14"
      slides={brands.map(({ slug, name, logo }) => (
        <li
          key={slug}
          className="flex shrink-0 snap-start justify-center max-md:w-[calc((100vw-1rem)/3.5)]"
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
                // As tall as every logo's band, as wide as the logo: the
                // width below is a guess the loaded file replaces.
                width={544}
                height={272}
                draggable={false}
                className="h-9 w-auto object-contain max-md:max-w-[calc((100vw-1rem)/3.5-1.25rem)] md:h-[42px]"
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
