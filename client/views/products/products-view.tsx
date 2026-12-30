"use client";

import { useLocale } from "next-intl";
import { createSerializer, useQueryStates } from "nuqs";
import { useEffect } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { BusyMark } from "~/components/busy-mark";
import { Swap } from "~/components/swap";
import { getPathname, usePathname } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { BrandCrumb } from "~/modules/brands/components/brand-logo";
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
import type { StoreDetail } from "~/modules/stores/types";
import { Skeleton } from "~/ui/skeleton";
import {
  BrandHeader,
  BrandHeaderSkeleton,
} from "~/widgets/product-list/brand-header";
import { DealsHeader } from "~/widgets/product-list/deals-header";
import {
  FilterChips,
  PhoneFilterChips,
  useFilterChips,
  useQuickFilters,
} from "~/widgets/product-list/filter-chips";
import { FilterPanel } from "~/widgets/product-list/filter-panel";
import { FilterSheet } from "~/widgets/product-list/filter-sheet";
import {
  ClearAll,
  ListFrame,
  PhoneChipsSkeleton,
  SidebarHeader,
  SidebarSkeleton,
  SortPillsSkeleton,
} from "~/widgets/product-list/list-frame";
import { ProductGridSkeleton } from "~/widgets/product-list/product-grid";
import { ProductResults } from "~/widgets/product-list/product-results";
import {
  PRODUCT_SORT_ICONS,
  SortPills,
  SortSheet,
} from "~/widgets/product-list/sort-control";
import { StoreSearch } from "~/widgets/store-list/store-search";
import {
  StoreHeader,
  StoreHeaderSkeleton,
  StorePanels,
  StoreTabs,
} from "~/widgets/store-page/store-header";
import { useStoreTab } from "~/widgets/store-page/use-store-tab";

const CATEGORY_PATH = /^\/categories\/([^/]+)$/;
const serialize = createSerializer(listParsers);

/** The list's state: all of it in the query, but for the category of
 * `/categories/[slug]`, which is in the path, and a brand page's brand. */
function useList(
  brand: BrandDetail | undefined,
  store: StoreDetail | undefined,
  deals: boolean,
) {
  const locale = useLocale();
  const [params, setParams] = useQueryStates(listParsers);
  const inPath = CATEGORY_PATH.exec(usePathname())?.[1];
  const list = deals
    ? dealsOf(params)
    : {
        ...listOf(params, {
          ...(inPath && { category: inPath }),
          ...(brand && { brand: [brand.slug] }),
          ...(store && { seller: [] }),
        }),
        ...(store && { store: store.slug }),
      };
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
 * `brand`, `/brands/[slug]` (PRD §12.13), with a `store`, the first tab of
 * `/stores/[slug]` (PRD §12.10) or, with `deals`, `/deals` (PRD §12.11). */
export function ProductsView({
  brand,
  store,
  deals = false,
}: {
  brand?: BrandDetail;
  store?: StoreDetail;
  deals?: boolean;
}) {
  const t = useT();
  const { list, change, setParams, inPath } = useList(brand, store, deals);
  const { q, filters } = list;
  const query = useProducts(list);
  const {
    total,
    facets: found,
    deals: summary,
  } = query.data?.pages[0]?.meta ?? {};
  useLiveDeals(summary?.nextEndsAt, query.refetch);
  // On its own page a brand or a store isn't a filter.
  const facets = found && {
    ...found,
    ...(brand && { brands: [] }),
    ...(store && { sellers: [] }),
  };
  const shown = brand ? { ...filters, brand: [] } : filters;
  const waiting = query.isPlaceholderData;
  const [, setTab] = useStoreTab();
  const search = (text: string) => {
    void setParams({ q: text || null });
    // From a store's reviews too.
    void setTab(null);
  };
  const clearAll = () => change(NO_FILTERS);
  const chips = useFilterChips(shown, facets);
  const quick = useQuickFilters(shown, facets, deals);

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
    sorts: sorts.map((value) => ({
      value,
      label: t(`list.sorts.${value}`),
      icon: PRODUCT_SORT_ICONS[value],
    })),
    value: list.sort,
    onChange: (sort: ProductSort) =>
      void setParams({ sort: sort === sorts[0] ? null : sort }),
  };
  const panel = facets && (
    <FilterPanel
      facets={facets}
      filters={shown}
      onChange={change}
      onAim={aim}
    />
  );
  const clear = <ClearAll show={chips.length > 0} onClick={clearAll} />;
  const page = (
    <ListFrame
      title={title}
      parents={
        brand
          ? [{ href: "/brands", name: t("shell.brands") }]
          : store
            ? [{ href: "/stores", name: t("shell.stores") }]
            : q || deals
              ? []
              : parents
      }
      crumb={
        deals ? (
          t("shell.deals")
        ) : brand ? (
          <BrandCrumb brand={brand} />
        ) : (
          store?.name
        )
      }
      toolbarOnTop={deals}
      back={
        brand
          ? "/brands"
          : store
            ? "/stores"
            : inPath
              ? `/categories?category=${facets?.category.path[0]?.slug ?? inPath}`
              : "/"
      }
      header={
        deals ? (
          <DealsHeader deals={summary ?? (query.isError ? null : undefined)} />
        ) : store ? (
          <StoreHeader store={store} />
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
      field={
        store && (
          <StoreSearch
            label={t("store.searchIn", { name: store.name })}
            meaning="products"
            value={q}
            onSearch={search}
          />
        )
      }
      searching={q !== ""}
      panel={
        store && ((list) => <StorePanels store={store}>{list}</StorePanels>)
      }
      count={
        total === undefined ? (
          !query.isError && <Skeleton className="h-3.5 w-20" />
        ) : (
          <span className="inline-flex items-center gap-2">
            {t.rich(deals ? "deals.count" : "list.count", {
              count: total,
              n: () => <AnimatedNumber value={total} />,
            })}
            <BusyMark on={waiting} />
          </span>
        )
      }
      pills={<SortPills {...sort} />}
      sheet={
        <>
          <FilterSheet
            filters={shown}
            active={chips.length}
            clear={clear}
            done={t.rich("filters.show", {
              count: total ?? 0,
              n: () => <AnimatedNumber value={total ?? 0} />,
            })}
          >
            {panel}
          </FilterSheet>
          <SortSheet {...sort} />
        </>
      }
      phoneChips={
        <PhoneFilterChips chips={chips} quick={quick} onChange={change} />
      }
      sidebar={
        <>
          <SidebarHeader count={chips.length}>{clear}</SidebarHeader>
          <Swap id={facets ? "ready" : query.isError ? "error" : "loading"}>
            {panel ?? (query.isError ? null : <SidebarSkeleton />)}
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
        onClearSearch={store && (() => search(""))}
        query={query}
      />
    </ListFrame>
  );
  return store ? <StoreTabs>{page}</StoreTabs> : page;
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

/** The page while the server prepares it. */
export function ProductsSkeleton({
  brand = false,
  store = false,
  deals = false,
}: {
  brand?: boolean;
  store?: boolean;
  deals?: boolean;
}) {
  const t = useT();
  return (
    <>
      <p role="status" className="sr-only">
        {t("list.loading")}
      </p>
      <ListFrame
        title={<Skeleton className="h-5 w-32 md:h-6 md:w-40" />}
        crumb={deals ? t("shell.deals") : <Skeleton className="h-3.5 w-20" />}
        toolbarOnTop={deals}
        header={
          deals ? (
            <DealsHeader />
          ) : store ? (
            <StoreHeaderSkeleton />
          ) : (
            brand && <BrandHeaderSkeleton />
          )
        }
        field={
          store && <Skeleton className="h-11 w-full rounded-lg md:h-[38px]" />
        }
        count={<Skeleton className="h-3.5 w-20" />}
        pills={<SortPillsSkeleton count={deals ? 5 : 8} />}
        sheet={
          <>
            <Skeleton className="h-10 flex-1 rounded-lg" />
            <Skeleton className="h-10 flex-1 rounded-lg" />
          </>
        }
        phoneChips={<PhoneChipsSkeleton />}
        sidebar={
          <>
            <SidebarHeader count={0} />
            <SidebarSkeleton />
          </>
        }
      >
        <ProductGridSkeleton deals={deals} />
      </ListFrame>
    </>
  );
}
