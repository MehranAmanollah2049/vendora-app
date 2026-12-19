"use client";

import { Collapse } from "~/components/collapse";
import { SeeAll } from "~/components/slider";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { useMe } from "~/modules/auth/queries";
import { ProductCard } from "~/modules/products/components/product-card";
import { useVisits } from "~/modules/visits/queries";

/** To swipe through; a desktop row fits 5. */
const SHOWN = 10;

/** "Recently viewed": signed in only, and only once there is something. It
 * opens above the next section, whose gap it brings along. */
export function RecentlyViewed() {
  const t = useT("home");
  const signedIn = Boolean(useMe().data);
  const visits = (useVisits().data ?? []).slice(0, SHOWN);
  return (
    <Collapse show={signedIn && visits.length > 0}>
      <section
        aria-label={t("recent")}
        className="mx-auto flex w-full max-w-[1320px] flex-col gap-3 pb-7 md:gap-4 md:pb-12"
      >
        <div className="flex items-center justify-between gap-4 px-4 md:px-6">
          <h2 className="truncate text-lg font-bold md:text-xl ltr:tracking-[-0.02em]">
            {t("recent")}
          </h2>
          <SeeAll href="/account/visits" title={t("recent")} />
        </div>
        <div className="max-lg:snap-row">
          {/* Each card brings its own hairlines: there can be fewer than 5. */}
          <ul className="flex max-lg:w-max max-lg:px-4 md:max-lg:px-6 lg:grid lg:grid-cols-[calc((100%-1px)/5+1px)_repeat(4,minmax(0,1fr))] lg:px-6">
            {visits.map((product, i) => (
              <li
                key={product.id}
                className={cn(
                  "border-border shrink-0 snap-start border-y border-e md:max-lg:scroll-ms-2 lg:w-auto",
                  // Its extra hairline, so every card is equally wide.
                  i === 0
                    ? "w-[174px] rounded-s-xl border-s md:max-lg:w-[212px]"
                    : "w-[173px] md:max-lg:w-[211px]",
                  i === 4 && "lg:rounded-e-xl",
                  i > 4 && "lg:hidden",
                  i === visits.length - 1 && "rounded-e-xl",
                )}
              >
                <ProductCard
                  product={product}
                  className={cn(
                    i === 0 && "rounded-s-[11px]",
                    i === 4 && "lg:rounded-e-[11px]",
                    i === visits.length - 1 && "rounded-e-[11px]",
                  )}
                />
              </li>
            ))}
          </ul>
        </div>
      </section>
    </Collapse>
  );
}
