"use client";

import { SliderSection } from "~/components/slider";
import { useT } from "~/i18n/use-t";
import { StoreCard } from "~/modules/stores/components/store-card";
import type { StoreCardData } from "~/modules/stores/types";

/** "Popular stores": the ones that sell the most. */
export function PopularStores({ stores }: { stores: StoreCardData[] }) {
  return (
    <SliderSection
      title={useT("home")("stores")}
      seeAll="/stores"
      perView={5}
      total={stores.length}
      // Room for the hover shadow, which the sliding track would clip.
      viewportClassName="md:-mx-2 md:-mt-1.5 md:-mb-4 md:px-2 md:pt-1.5 md:pb-4"
      trackClassName="gap-3 md:gap-4"
      slides={stores.map((store) => (
        <li
          key={store.slug}
          className="w-63 shrink-0 snap-start md:w-[calc((100%-32px)/3)] xl:w-[calc((100%-64px)/5)]"
        >
          <StoreCard store={store} />
        </li>
      ))}
    />
  );
}
