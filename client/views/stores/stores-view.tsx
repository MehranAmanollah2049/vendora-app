"use client";

import {
  FireIcon,
  PackageIcon,
  SparklesIcon,
  StarIcon,
} from "@hugeicons/core-free-icons";
import { useQueryStates } from "nuqs";

import { AnimatedNumber } from "~/components/animated-number";
import { BusyMark } from "~/components/busy-mark";
import { Swap } from "~/components/swap";
import { useT } from "~/i18n/use-t";
import { paramsOf } from "~/modules/products/params";
import {
  NO_STORE_FILTERS,
  STORE_SORTS,
  storeListOf,
  storeParsers,
  type StoreFilters,
  type StoreSort,
} from "~/modules/stores/params";
import { useStores } from "~/modules/stores/queries";
import { Skeleton } from "~/ui/skeleton";
import {
  FilterChips,
  PhoneFilterChips,
} from "~/widgets/product-list/filter-chips";
import { FilterSheet } from "~/widgets/product-list/filter-sheet";
import {
  ClearAll,
  ListFrame,
  PhoneChipsSkeleton,
  SidebarHeader,
  SidebarSkeleton,
  SortPillsSkeleton,
} from "~/widgets/product-list/list-frame";
import { SortPills, SortSheet } from "~/widgets/product-list/sort-control";
import {
  StoreFilterPanel,
  useStoreChips,
} from "~/widgets/store-list/store-filters";
import {
  StoreGridSkeleton,
  StoreResults,
} from "~/widgets/store-list/store-results";
import { StoreSearch } from "~/widgets/store-list/store-search";
import { HeartIcon } from "~/ui/heart";

const SORT_ICONS = {
  popular: FireIcon,
  liked: HeartIcon,
  rating: StarIcon,
  products: PackageIcon,
  newest: SparklesIcon,
};

/** `/stores` (PRD §12.10, boards `Stores`, `MobileStores` and
 * `MobileStoresFilters`). */
export function StoresView() {
  const t = useT();
  const [params, setParams] = useQueryStates(storeParsers);
  const list = storeListOf(params);
  const { filters } = list;
  const query = useStores(list);
  const { total, facets } = query.data?.pages[0]?.meta ?? {};
  const waiting = query.isPlaceholderData;

  const change = (next: Partial<StoreFilters>) =>
    void setParams(paramsOf({ ...next, ...(next.q === "" && { q: null }) }));
  const clearAll = () => void setParams(NO_STORE_FILTERS);
  const { chips, quick } = useStoreChips(filters, facets);
  const sort = {
    sorts: STORE_SORTS.map((value) => ({
      value,
      label: t(`stores.sorts.${value}`),
      icon: SORT_ICONS[value],
    })),
    value: list.sort,
    onChange: (sort: StoreSort) =>
      void setParams({ sort: sort === STORE_SORTS[0] ? null : sort }),
  };
  const clear = <ClearAll show={chips.length > 0} onClick={clearAll} />;
  const panel = facets && (
    <StoreFilterPanel facets={facets} filters={filters} onChange={change} />
  );
  return (
    <ListFrame
      title={t("shell.stores")}
      field={
        <StoreSearch
          label={t("stores.search")}
          meaning="stores"
          value={params.q ?? ""}
          onSearch={(q) => change({ q })}
        />
      }
      count={
        total === undefined ? (
          !query.isError && <Skeleton className="h-3.5 w-20" />
        ) : (
          <span className="inline-flex items-center gap-2">
            <span role="status">
              {t.rich("brands.stores", {
                count: total,
                n: () => <AnimatedNumber value={total} />,
              })}
            </span>
            <BusyMark on={waiting} />
          </span>
        )
      }
      pills={<SortPills {...sort} />}
      sheet={
        <>
          <FilterSheet
            filters={filters}
            active={chips.length}
            clear={clear}
            done={t.rich("stores.show", {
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
      <StoreResults
        query={query}
        filtered={chips.length > 0}
        onClear={clearAll}
      />
    </ListFrame>
  );
}

/** The page while the server prepares it. */
export function StoresSkeleton() {
  const t = useT("shell");
  return (
    <ListFrame
      title={t("stores")}
      field={<Skeleton className="h-11 rounded-lg md:h-[38px]" />}
      count={<Skeleton className="h-3.5 w-20" />}
      pills={<SortPillsSkeleton count={STORE_SORTS.length} />}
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
      <StoreGridSkeleton />
    </ListFrame>
  );
}
