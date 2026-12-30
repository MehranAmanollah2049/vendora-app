"use client";

import { AlertCircleIcon, Store01Icon } from "@hugeicons/core-free-icons";
import { Suspense } from "react";

import { EmptyState } from "~/components/empty-state";
import { Swap } from "~/components/swap";
import { useT } from "~/i18n/use-t";
import { useHome } from "~/modules/home/queries";
import type { Home } from "~/modules/home/types";
import { useLiveDeals } from "~/modules/products/live-deals";
import { useMyStories, useOwnStories } from "~/modules/stories/queries";
import { Button } from "~/ui/button";
import { Skeleton } from "~/ui/skeleton";
import { BestSellers } from "~/widgets/home/best-sellers";
import { BrandStrip } from "~/widgets/home/brand-strip";
import { CategoryStrip } from "~/widgets/home/category-strip";
import { Departments } from "~/widgets/home/departments";
import { FlashDeals } from "~/widgets/home/flash-deals";
import { Hero } from "~/widgets/home/hero";
import { PopularStores } from "~/widgets/home/popular-stores";
import { RecentlyViewed } from "~/widgets/home/recently-viewed";
import { ShippingCard, WalletCard } from "~/widgets/home/side-cards";
import { HomeTopBar } from "~/widgets/phone-bars/home-top-bar";
import { PhoneFooter } from "~/widgets/site-footer/site-footer";
import { StoriesRow } from "~/widgets/stories/stories-row";

const SECTIONS = "flex flex-col gap-7 pt-4 md:gap-12 md:pt-6 md:pb-16";
const TOP =
  "mx-auto grid w-full max-w-[1320px] gap-4 px-4 md:px-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]";
const SIDE = "grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-1 lg:grid-rows-2";

/** The home page (PRD §4.21, boards `Main` and `MobileHome`). */
export function HomeView() {
  const t = useT();
  // The stories row waits inside Suspense, which renders after hydration:
  // its personal lists start here, with /me, so a signed-in row opens as
  // soon as a guest's (owner, 2026-12-30). Same queries, shared cache.
  useMyStories();
  useOwnStories();
  const { data, isError, isFetching, refetch } = useHome();
  useLiveDeals(data?.dealsEndAt, refetch);
  return (
    <>
      <HomeTopBar />
      <h1 className="sr-only">{t("home.title")}</h1>
      <Swap id={data ? "ready" : isError ? "error" : "loading"}>
        {data ? (
          <Sections home={data} />
        ) : isError ? (
          <EmptyState
            icon={AlertCircleIcon}
            title={t("home.loadFailed")}
            action={
              <Button
                variant="secondary"
                loading={isFetching}
                onClick={() => void refetch()}
              >
                {t("auth.code.retry")}
              </Button>
            }
          />
        ) : (
          <HomeSkeleton />
        )}
      </Swap>
      <PhoneFooter />
    </>
  );
}

function Sections({ home }: { home: Home }) {
  const t = useT("home");
  const { banners, categories, departments, deals, freeShippingOver } = home;
  // A response cached before these fields existed lacks them.
  const { brands = [], bestSellers = [], stores = [] } = home;
  return (
    <div className={SECTIONS}>
      <div className={TOP}>
        {banners.length > 0 && <Hero banners={banners} />}
        <div className={SIDE}>
          <WalletCard />
          <ShippingCard over={freeShippingOver} />
        </div>
      </div>
      {/* Phones: right under the top bar (board `MobileHomeStories`). It
          reads `?story=`, which a static page may only do inside Suspense:
          without it each rebuild fails and the home page turns 404. */}
      <Suspense>
        <StoriesRow className="max-md:-order-1" />
      </Suspense>
      {brands.length > 0 && <BrandStrip brands={brands} />}
      {categories.length > 0 ? (
        <CategoryStrip categories={categories} />
      ) : (
        <EmptyState
          icon={Store01Icon}
          title={t("emptyTitle")}
          description={t("emptyText")}
        />
      )}
      <FlashDeals deals={deals} endsAt={home.dealsEndAt} />
      {departments.length > 0 && <Departments departments={departments} />}
      <div>
        <RecentlyViewed />
        <BestSellers rows={bestSellers} />
      </div>
      {stores.length > 0 && <PopularStores stores={stores} />}
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div className={SECTIONS}>
      <div className={TOP}>
        <Skeleton className="h-[152px] rounded-2xl md:h-[340px]" />
        <div className={SIDE}>
          <Skeleton className="h-[150px] rounded-2xl lg:h-auto" />
          <Skeleton className="h-[150px] rounded-2xl lg:h-auto" />
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-1 overflow-hidden px-4 md:gap-4 md:px-6">
        <Skeleton className="h-6 w-40" />
        <div className="flex h-11 items-center gap-10 md:h-13">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-5 w-20 shrink-0 md:flex-1" />
          ))}
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-3 overflow-hidden px-4 md:px-6">
        <Skeleton className="h-6 w-40" />
        <div className="flex gap-7 md:gap-5">
          {Array.from({ length: 6 }, (_, i) => (
            <div
              key={i}
              className="flex w-22 shrink-0 flex-col gap-2.5 md:w-auto md:flex-1"
            >
              <div className="flex h-[90px] items-end md:h-32">
                <Skeleton className="h-12 w-full rounded-[14px] md:h-16 md:rounded-2xl" />
              </div>
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-5 w-20" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
