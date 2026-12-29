"use client";

import {
  ArrowTurnBackwardIcon,
  Calendar03Icon,
  DeliveryTruck01Icon,
  Location01Icon,
  PackageIcon,
  ShoppingBag01Icon,
  StarIcon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import type { ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { Fact, FACT, FACTS } from "~/components/fact";
import { RollingText } from "~/components/rolling-text";
import { ShareButton } from "~/components/share-button";
import { StatusBadge } from "~/components/status-badge";
import { useHydrated } from "~/hooks/use-hydrated";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatMonthYear } from "~/lib/dates";
import { compact, formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { LikeButton } from "~/modules/stores/components/like-button";
import { StoreLogo } from "~/modules/stores/components/store-logo";
import { useStoreLike } from "~/modules/stores/queries";
import type { StoreDetail } from "~/modules/stores/types";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/ui/tabs";
import { HighlightsRow, StoreStoryLogo } from "~/widgets/stories/store-stories";

import { StoreReviews } from "./store-reviews";
import { useStoreTab, type StoreTab } from "./use-store-tab";
import { HeartIcon } from "~/ui/heart";

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
const FRAME = "flex flex-col gap-3.5 md:gap-6";
const TILES = `${FACTS} md:grid-cols-3 xl:grid-cols-6`;
const LOGO = "grid shrink-0 *:col-start-1 *:row-start-1";

/** Around the whole page: its tabs are in the header, what they show is under
 * it. */
export function StoreTabs({ children }: { children: ReactNode }) {
  const [tab, setTab] = useStoreTab();
  return (
    <Tabs value={tab} onValueChange={(value: StoreTab) => void setTab(value)}>
      {children}
    </Tabs>
  );
}

/** The product list in its tab, and the reviews in theirs. */
export function StorePanels({
  store,
  children,
}: {
  store: StoreDetail;
  children: ReactNode;
}) {
  return (
    <>
      <TabsContent value="products" tabIndex={-1} className="outline-none">
        {children}
      </TabsContent>
      <TabsContent value="reviews" tabIndex={-1} className="outline-none">
        <StoreReviews store={store} />
      </TabsContent>
    </>
  );
}

/** Who a store is, its facts and the page's tabs (PRD §12.10, boards `Store`
 * and `MobileStore`). */
export function StoreHeader({ store }: { store: StoreDetail }) {
  const t = useT();
  const locale = useLocale() as Locale;
  const { name, city, country, description } = store;
  return (
    <section aria-label={name} className={FRAME}>
      <div className="flex items-center gap-3.5 max-md:flex-wrap md:gap-6">
        {/* Both sizes are in the page; CSS shows one. */}
        <span className={LOGO}>
          <StoreStoryLogo
            store={store}
            logo={(size) => <StoreLogo store={store} size={size} />}
          />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 md:gap-2.5">
          <div className="flex flex-wrap items-center gap-2 md:gap-2.5">
            <h1 className="min-w-0 text-[22px] leading-[1.15] font-bold wrap-break-word md:text-[34px] md:leading-[1.05] ltr:tracking-[-0.03em] rtl:leading-[1.3]">
              {name}
            </h1>
            <StatusBadge tone={store.isPlatform ? "ok" : "progress"}>
              {store.isPlatform
                ? t("store.official")
                : t(`stores.types.${store.businessType}`)}
            </StatusBadge>
          </div>
          {description && (
            <About className="max-md:hidden">{description}</About>
          )}
          <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px]">
            <span className="flex items-center gap-[5px]">
              <Icon icon={Location01Icon} size={15} className="text-faint" />
              {t("store.place", { city, country })}
            </span>
            <span className="flex items-center gap-[5px]">
              <Icon icon={Calendar03Icon} size={15} className="text-faint" />
              {/* Browsers without Kurdish dates write them in Arabic. */}
              <span suppressHydrationWarning>
                {t("store.since", {
                  date: formatMonthYear(store.createdAt, locale),
                })}
              </span>
            </span>
          </div>
        </div>
        <Actions store={store} className="max-md:hidden" />
      </div>
      {description && <About className="md:hidden">{description}</About>}
      <Actions store={store} className="md:hidden" />
      <HighlightsRow store={store} />
      <Facts store={store} />
      <TabsList
        aria-label={t("store.sections")}
        className="border-border flex gap-6 border-b max-md:-mx-4 max-md:px-4 md:gap-7"
      >
        <Tab value="products" icon={PackageIcon} count={store.productCount}>
          {t("store.products")}
        </Tab>
        <Tab value="reviews" icon={StarIcon} count={store.rating.count}>
          {t("reviews.tab")}
        </Tab>
      </TabsList>
    </section>
  );
}

const About = ({
  className,
  children,
}: {
  className: string;
  children: string;
}) => (
  <p
    className={`${className} text-ink-hover max-w-[660px] text-sm leading-[1.55] md:text-[15px]`}
  >
    {children}
  </p>
);

const Actions = ({
  store,
  className,
}: {
  store: StoreDetail;
  className: string;
}) => {
  const t = useT("store");
  return (
    <div className={cn("flex gap-2 md:self-start md:pt-1.5", className)}>
      <LikeButton
        store={store}
        outlined
        className="max-md:h-11 max-md:flex-1"
      />
      <ShareButton
        name={store.name}
        label={t("share")}
        className="max-md:size-11"
      />
    </div>
  );
};

function Facts({ store }: { store: StoreDetail }) {
  const t = useT("store");
  const word = useT("reviews");
  const locale = useLocale() as Locale;
  const hydrated = useHydrated();
  const [, setTab] = useStoreTab();
  const { likes } = useStoreLike(store);
  const { rating, salesCount, shipsInDays, returnDays } = store;
  const days = (count: number) =>
    t.rich("days", { count, n: () => <AnimatedNumber value={count} /> });
  return (
    <dl className={TILES}>
      <div className="relative max-md:w-44 max-md:shrink-0 max-md:snap-start">
        <Fact
          icon={StarIcon}
          iconClassName="text-star [&_path]:fill-current"
          label={t("rating")}
          note={
            rating.count > 0 ? (
              <>
                <b
                  className={cn(
                    "font-semibold",
                    rating.avg >= 3.5 ? "text-like" : "text-foreground",
                  )}
                >
                  {word(`labels.${Math.round(rating.avg)}`)}
                </b>
                {" · "}
                {t.rich("ratings", {
                  count: rating.count,
                  n: () => (
                    <AnimatedNumber
                      value={rating.count}
                      options={compact(rating.count, 1000)}
                    />
                  ),
                })}
              </>
            ) : (
              t("noRatings")
            )
          }
          className="h-full max-md:w-full"
        >
          {rating.count > 0 ? (
            <>
              <AnimatedNumber value={rating.avg} options={ONE_DECIMAL} />
              <span className="text-faint ms-1 font-sans text-[13px] font-medium tracking-normal">
                {t("outOf")}
              </span>
            </>
          ) : (
            t("new")
          )}
        </Fact>
        {/* Over the tile: a button can't hold a list's terms. */}
        <button
          type="button"
          disabled={!hydrated}
          aria-label={t("seeReviews")}
          onClick={() => void setTab("reviews")}
          className="hover:bg-foreground/4 focus-visible:ring-ring absolute inset-0 rounded-[14px] transition-colors duration-200 outline-none focus-visible:ring-2"
        >
          <Ripple />
        </button>
      </div>
      <Fact icon={ShoppingBag01Icon} label={t("sales")} note={t("delivered")}>
        <AnimatedNumber
          value={salesCount}
          options={compact(salesCount, 10_000)}
        />
      </Fact>
      <Fact icon={PackageIcon} label={t("products")} note={t("forSale")}>
        <AnimatedNumber
          value={store.productCount}
          options={compact(store.productCount, 1000)}
        />
      </Fact>
      <Fact icon={HeartIcon} label={t("likes")} note={t("likesNote")}>
        <RollingText text={formatNumber(likes, locale)} />
      </Fact>
      <Fact
        icon={DeliveryTruck01Icon}
        label={t("shipping")}
        note={t("shipsFrom", { city: store.city })}
      >
        {shipsInDays > 0 ? days(shipsInDays) : t("sameDay")}
      </Fact>
      <Fact
        icon={ArrowTurnBackwardIcon}
        label={t("returns")}
        note={t(returnDays > 0 ? "returnsNote" : "noReturnsNote")}
      >
        {returnDays > 0 ? days(returnDays) : t("noReturns")}
      </Fact>
    </dl>
  );
}

function Tab({
  value,
  icon,
  count,
  children,
}: {
  value: StoreTab;
  icon: typeof StarIcon;
  count: number;
  children: string;
}) {
  const hydrated = useHydrated();
  return (
    <TabsTrigger
      value={value}
      disabled={!hydrated}
      className="group text-muted-foreground hover:text-foreground data-active:text-foreground after:bg-brand focus-visible:ring-ring relative flex h-12 items-center gap-1.5 rounded-sm text-sm font-medium transition-colors duration-200 outline-none after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:scale-x-0 after:rounded-full after:transition-transform after:duration-300 focus-visible:ring-2 data-active:font-semibold data-active:after:scale-x-100 motion-reduce:after:transition-none md:text-[15px]"
    >
      <Icon
        icon={icon}
        size={18}
        className="text-faint group-hover:text-brand group-data-active:text-brand transition-colors duration-200"
      />
      {children}
      <AnimatedNumber
        value={count}
        className="text-faint text-xs font-medium"
      />
    </TabsTrigger>
  );
}

export function StoreHeaderSkeleton() {
  return (
    <div aria-hidden className={FRAME}>
      <div className="flex items-center gap-3.5 md:gap-6">
        <Skeleton className="size-18 shrink-0 rounded-[20px] md:size-28 md:rounded-[31px]" />
        <div className="flex flex-1 flex-col gap-2.5">
          <Skeleton className="h-6 w-40 md:h-9 md:w-64" />
          <Skeleton className="h-5 w-full max-w-[480px] max-md:hidden" />
          <Skeleton className="h-4 w-48" />
        </div>
        <Skeleton className="h-10 w-40 rounded-lg max-md:hidden md:self-start" />
      </div>
      <Skeleton className="h-11 w-full md:hidden" />
      <Skeleton className="h-11 w-full rounded-lg md:hidden" />
      <div className={TILES}>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className={`${FACT} h-[98px] md:h-[107px]`} />
        ))}
      </div>
      <div className="border-border flex h-[49px] items-center gap-7 border-b">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-5 w-24" />
      </div>
    </div>
  );
}
