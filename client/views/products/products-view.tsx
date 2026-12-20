"use client";

import { FilterHorizontalIcon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { createSerializer, useQueryStates } from "nuqs";
import { useEffect, type ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { Breadcrumb } from "~/components/breadcrumb";
import { Collapse } from "~/components/collapse";
import { CountPill } from "~/components/filter-controls";
import { Swap } from "~/components/swap";
import { getPathname, usePathname } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { startProgress } from "~/lib/progress";
import type { BrandDetail } from "~/modules/brands/types";
import { knownAttrs } from "~/modules/products/attributes";
import {
  DEAL_SORTS,
  dealsOf,
  listOf,
  listParsers,
  NO_FILTERS,
  paramsOf,
  sortsFor,
  type Filters,
  type ProductSort,
} from "~/modules/products/params";
import { useLiveDeals } from "~/modules/products/live-deals";
import {
  usePrefetchProducts,
  useProducts,
  useSameProducts,
} from "~/modules/products/queries";
import type { Facets } from "~/modules/products/types";
import { cn } from "~/lib/utils";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { BackButton } from "~/widgets/phone-bars/back-button";
import {
  BrandHeader,
  BrandHeaderSkeleton,
} from "~/widgets/product-list/brand-header";
import { DealsHeader } from "~/widgets/product-list/deals-header";
import {
  FilterChips,
  PhoneFilterChips,
  useFilterChips,
} from "~/widgets/product-list/filter-chips";
import { FilterPanel } from "~/widgets/product-list/filter-panel";
import { FilterSheet } from "~/widgets/product-list/filter-sheet";
import { ProductGridSkeleton } from "~/widgets/product-list/product-grid";
import { ProductResults } from "~/widgets/product-list/product-results";
import { LIST_ID } from "~/widgets/product-list/scroll-to-list";
import { SearchBox } from "~/widgets/search/search-box";
import { SortPills, SortSheet } from "~/widgets/product-list/sort-control";

const CATEGORY_PATH = /^\/categories\/([^/]+)$/;
const serialize = createSerializer(listParsers);

/** The list's state: all of it in the query, but for the category of
 * `/categories/[slug]`, which is in the path, and a brand page's brand. */
function useList(brand: BrandDetail | undefined, deals: boolean) {
  const locale = useLocale();
  const [params, setParams] = useQueryStates(listParsers);
  const inPath = CATEGORY_PATH.exec(usePathname())?.[1];
  const list = deals
    ? dealsOf(params)
    : listOf(params, {
        ...(inPath && { category: inPath }),
        ...(brand && { brand: [brand.slug] }),
      });
  const change = (next: Partial<Filters>) => {
    if (!inPath || next.category === undefined) {
      void setParams(paramsOf(next));
      return;
    }
    // Another category is another path. Without a request to the server, so
    // the list changes in place, as it does on `/products`.
    const path = getPathname({
      locale,
      href: next.category ? `/categories/${next.category}` : "/products",
    });
    const rest = paramsOf({ ...next, category: null });
    window.history.replaceState(
      null,
      "",
      path + serialize(window.location.search, rest),
    );
  };
  return { list, change, setParams, inPath };
}

/** `/products` (PRD §12.3, boards `Products`, `ProductsClothing` and their
 * phone versions), also the search results, `/categories/[slug]` and, with a
 * `brand`, `/brands/[slug]` (PRD §12.13) or, with `deals`, `/deals`
 * (PRD §12.11). */
export function ProductsView({
  brand,
  deals = false,
}: {
  brand?: BrandDetail;
  deals?: boolean;
}) {
  const t = useT();
  const { list, change, setParams, inPath } = useList(brand, deals);
  const { q, filters } = list;
  const query = useProducts(list);
  const {
    total,
    facets: found,
    deals: summary,
  } = query.data?.pages[0]?.meta ?? {};
  useLiveDeals(summary?.nextEndsAt, query.refetch);
  // On its own page a brand isn't a filter.
  const facets = brand && found ? { ...found, brands: [] } : found;
  const shown = brand ? { ...filters, brand: [] } : filters;
  const waiting = query.isPlaceholderData;
  useEffect(() => (waiting ? startProgress() : undefined), [waiting]);
  const clearAll = () => change(NO_FILTERS);
  const chips = useFilterChips(shown, facets);

  const prefetch = usePrefetchProducts();
  const aim = (next: Partial<Filters>) =>
    prefetch({ ...list, filters: { ...filters, ...next } });
  const reuse = useSameProducts();

  // What another category doesn't have leaves the URL (PRD §4.17).
  const known =
    facets && !query.isPlaceholderData
      ? knownAttrs(filters.attrs, facets.attributes)
      : filters.attrs;
  const stale = JSON.stringify(known) !== JSON.stringify(filters.attrs);
  useEffect(() => {
    if (!stale) return;
    reuse({ ...list, filters: { ...filters, attrs: known } }, query.data);
    void setParams(paramsOf({ attrs: known }));
    // The rest is new on every render; `stale` says when it matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stale, setParams]);

  const { name, parents } = placeOf(filters.category, facets?.category);
  const everything = brand
    ? t("brands.allOf", { name: brand.name })
    : t(deals ? "deals.all" : "shell.allProducts");
  const title = q ? t("list.results", { q }) : (name ?? everything);
  const sorts = deals ? DEAL_SORTS : sortsFor(list.q);
  const sort = {
    sorts,
    value: list.sort,
    onChange: (sort: ProductSort) =>
      void setParams({ sort: sort === sorts[0] ? null : sort }),
  };
  const clear = (
    <Collapse show={chips.length > 0}>
      <button
        type="button"
        onClick={clearAll}
        className="text-link hover:text-link-hover focus-visible:ring-ring h-[30px] rounded-md px-1 text-[13px] font-semibold whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset"
      >
        {t("filters.clearAll")}
      </button>
    </Collapse>
  );
  return (
    <Frame
      title={title}
      parents={
        brand
          ? [{ href: "/brands", name: t("shell.brands") }]
          : q || deals
            ? []
            : parents
      }
      crumb={deals ? t("shell.deals") : brand?.name}
      toolbarOnTop={deals}
      back={
        brand
          ? "/brands"
          : inPath
            ? `/categories?category=${facets?.category.path[0]?.slug ?? inPath}`
            : "/"
      }
      header={
        deals ? (
          <DealsHeader deals={summary ?? (query.isError ? null : undefined)} />
        ) : (
          brand && (
            <BrandHeader
              brand={brand}
              category={filters.category}
              onCategory={(category) => change({ category })}
            />
          )
        )
      }
      count={
        total === undefined ? (
          !query.isError && <Skeleton className="h-3.5 w-20" />
        ) : (
          <span>
            {t.rich(deals ? "deals.count" : "list.count", {
              count: total,
              n: () => <AnimatedNumber value={total} />,
            })}
          </span>
        )
      }
      pills={<SortPills {...sort} />}
      sheet={
        <>
          <FilterSheet
            facets={facets}
            filters={shown}
            onChange={change}
            onAim={aim}
            active={chips.length}
            total={total ?? 0}
            clear={clear}
          />
          <SortSheet {...sort} />
        </>
      }
      phoneChips={
        <PhoneFilterChips
          chips={chips}
          filters={shown}
          facets={facets}
          deals={deals}
          onChange={change}
        />
      }
      sidebar={
        <>
          <SidebarHeader count={chips.length}>{clear}</SidebarHeader>
          <Swap id={facets ? "ready" : query.isError ? "error" : "loading"}>
            {facets ? (
              <FilterPanel
                facets={facets}
                filters={shown}
                onChange={change}
                onAim={aim}
              />
            ) : query.isError ? null : (
              <SidebarSkeleton />
            )}
          </Swap>
        </>
      }
      chips={<FilterChips chips={chips} onChange={change} />}
    >
      <ProductResults
        q={q}
        filtered={chips.length > 0}
        deals={deals}
        onClear={clearAll}
        query={query}
      />
    </Frame>
  );
}

/** The chosen category's name and what is above it. It was clicked on the
 * level still shown, so both are there before its list is. */
function placeOf(slug: string | null, level: Facets["category"] | undefined) {
  if (!slug || !level) return { parents: [] };
  const at = level.path.findIndex((c) => c.slug === slug);
  const above = at < 0 ? level.path : level.path.slice(0, at);
  const option = level.options.find((c) => c.slug === slug);
  return {
    name: at < 0 ? option?.name : level.path[at]!.name,
    parents: above.map((c) => ({
      href: `/categories/${c.slug}`,
      name: c.name,
    })),
  };
}

function SidebarHeader({
  count,
  children,
}: {
  count: number;
  children?: ReactNode;
}) {
  const t = useT("filters");
  return (
    <div className="border-border flex h-11 items-center gap-2 border-b">
      <Icon icon={FilterHorizontalIcon} size={18} />
      <h2 className="text-[17px] font-bold ltr:tracking-[-0.02em]">
        {t("title")}
      </h2>
      <CountPill count={count} />
      <span className="ms-auto">{children}</span>
    </div>
  );
}

/** Category, brand and price, as they open. */
function SidebarSkeleton() {
  return (
    <div aria-hidden>
      {[7, 6, 2].map((rows) => (
        <div
          key={rows}
          className="border-border flex flex-col gap-4 border-b pt-4 pb-5"
        >
          <div className="flex items-center gap-2.5">
            <Skeleton className="size-[18px]" />
            <Skeleton className="h-3.5 w-24" />
          </div>
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="flex h-5 items-center gap-2.5">
              <Skeleton className="size-5" />
              <Skeleton className={i % 2 ? "h-3 w-24" : "h-3 w-32"} />
              <Skeleton className="ms-auto h-3 w-6" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** The page while the server prepares it. */
export function ProductsSkeleton({
  brand = false,
  deals = false,
}: {
  brand?: boolean;
  deals?: boolean;
}) {
  const t = useT();
  return (
    <>
      <p role="status" className="sr-only">
        {t("list.loading")}
      </p>
      <Frame
        title={<Skeleton className="h-5 w-32 md:h-6 md:w-40" />}
        crumb={deals ? t("shell.deals") : <Skeleton className="h-3.5 w-20" />}
        toolbarOnTop={deals}
        header={deals ? <DealsHeader /> : brand && <BrandHeaderSkeleton />}
        count={<Skeleton className="h-3.5 w-20" />}
        pills={
          <div className="border-border flex h-[47px] items-center gap-2 overflow-hidden border-b pb-3">
            {Array.from({ length: deals ? 5 : 8 }, (_, i) => (
              <Skeleton
                key={i}
                className="h-[34px] w-24 shrink-0 rounded-full"
              />
            ))}
          </div>
        }
        sheet={
          <>
            <Skeleton className="h-10 flex-1 rounded-lg" />
            <Skeleton className="h-10 flex-1 rounded-lg" />
          </>
        }
        phoneChips={
          <div className="flex gap-2 overflow-hidden px-4 pb-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-8 w-28 shrink-0 rounded-full" />
            ))}
          </div>
        }
        sidebar={
          <>
            <SidebarHeader count={0} />
            <SidebarSkeleton />
          </>
        }
      >
        <ProductGridSkeleton deals={deals} />
      </Frame>
    </>
  );
}

function Frame({
  title,
  parents,
  crumb,
  back = "/",
  header,
  toolbarOnTop = !header,
  count,
  pills,
  sheet,
  phoneChips,
  sidebar,
  chips,
  children,
}: {
  title: ReactNode;
  /** The categories above, in the breadcrumb. */
  parents?: { href: string; name: string }[];
  /** In the breadcrumb, instead of the title. */
  crumb?: ReactNode;
  /** Where the phone's back arrow goes. */
  back?: string;
  /** Above the list, with the page's main heading. */
  header?: ReactNode;
  /** On phones, the filter and sort buttons in the page's bar; otherwise they
   * are between the header and the list. */
  toolbarOnTop?: boolean;
  count: ReactNode;
  /** The sorts on desktop; the filter and sort buttons on phones. */
  pills: ReactNode;
  sheet: ReactNode;
  /** The active filters, and the desktop filters themselves. */
  phoneChips: ReactNode;
  sidebar: ReactNode;
  chips?: ReactNode;
  children: ReactNode;
}) {
  const Title = header ? "h2" : "h1";
  const toolbar = (
    <>
      <div className="flex gap-2 px-4 pb-2.5">{sheet}</div>
      {phoneChips}
    </>
  );
  return (
    <>
      <div className="bg-background border-border sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] md:hidden">
        <div className="flex h-14 items-center gap-1 px-2">
          <BackButton href={back} />
          {header ? (
            // The header below says it as the heading.
            <div
              aria-hidden
              className="font-display min-w-0 flex-1 truncate text-[17px] font-bold"
            >
              {crumb}
            </div>
          ) : (
            <h1 className="min-w-0 flex-1 truncate text-[17px] font-bold">
              {title}
            </h1>
          )}
          <SearchBox as="icon" full />
        </div>
        {toolbarOnTop && toolbar}
      </div>
      <div
        className={cn(
          "mx-auto flex w-full max-w-[1320px] flex-col gap-[18px] px-4 md:px-6 md:pt-[18px]",
          header ? "pt-4 md:pb-3" : "max-md:hidden",
        )}
      >
        <div className="max-md:hidden">
          <Breadcrumb parents={parents} page={crumb ?? title} />
        </div>
        {header}
      </div>
      <div
        id={header ? LIST_ID : undefined}
        // Below the phone's bar, with or without the toolbar in it.
        className={cn(
          "md:scroll-mt-0",
          toolbarOnTop
            ? "max-md:scroll-mt-[calc(151px+env(safe-area-inset-top))]"
            : "max-md:scroll-mt-[calc(57px+env(safe-area-inset-top))]",
        )}
      >
        {!toolbarOnTop && (
          <div className="bg-background border-border sticky top-[calc(57px+env(safe-area-inset-top))] z-20 border-b pt-4 md:hidden">
            {toolbar}
          </div>
        )}
        <div className="mx-auto flex w-full max-w-[1320px] items-start gap-8 px-4 pt-3 md:px-6 md:pt-[18px] md:pb-14">
          <aside className="w-68 shrink-0 max-md:hidden">{sidebar}</aside>
          <div className="flex min-w-0 flex-1 flex-col gap-2 md:gap-3.5">
            <div className="flex items-baseline gap-3 md:h-8">
              <Title className="min-w-0 truncate text-2xl leading-8 font-bold max-md:hidden ltr:tracking-[-0.03em]">
                {title}
              </Title>
              <div className="text-muted-foreground flex h-5 shrink-0 items-center text-[13px] md:text-sm">
                {count}
              </div>
            </div>
            <div className="max-md:hidden">{pills}</div>
            <div>
              <div className="max-md:hidden">{chips}</div>
              {children}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
