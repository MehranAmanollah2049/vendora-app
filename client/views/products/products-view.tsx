"use client";

import {
  ArrowLeft01Icon,
  FilterHorizontalIcon,
} from "@hugeicons/core-free-icons";
import { useQueryStates } from "nuqs";
import { useDeferredValue, useEffect, useState, type ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { Breadcrumb } from "~/components/breadcrumb";
import { Collapse } from "~/components/collapse";
import { CountPill } from "~/components/filter-controls";
import { Swap } from "~/components/swap";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { startProgress } from "~/lib/progress";
import { cn } from "~/lib/utils";
import { knownAttrs } from "~/modules/products/attributes";
import {
  listOf,
  listParsers,
  NO_FILTERS,
  paramsOf,
  sortsFor,
  type Filters,
  type ProductSort,
} from "~/modules/products/params";
import { useProducts } from "~/modules/products/queries";
import type { Facets } from "~/modules/products/types";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import {
  FilterChips,
  PhoneFilterChips,
  useFilterChips,
} from "~/widgets/product-list/filter-chips";
import { FilterPanel } from "~/widgets/product-list/filter-panel";
import { FilterSheet } from "~/widgets/product-list/filter-sheet";
import { ProductGridSkeleton } from "~/widgets/product-list/product-grid";
import { ProductResults } from "~/widgets/product-list/product-results";
import { SortPills, SortSheet } from "~/widgets/product-list/sort-control";

/** `/products` (PRD §12.3, boards `Products`, `ProductsClothing` and their
 * phone versions), also the search results. */
export function ProductsView() {
  const t = useT();
  const [params, setParams] = useQueryStates(listParsers);
  const list = listOf(params);
  const { q, filters } = list;
  const query = useProducts(list);
  const { total, facets } = query.data?.pages[0]?.meta ?? {};
  // The filters answer first; the cards are drawn after them, in small steps
  // that leave the animations their frames.
  const cards = useDeferredValue(query.data);
  const waiting = query.isPlaceholderData;
  useEffect(() => (waiting ? startProgress() : undefined), [waiting]);
  const change = (next: Partial<Filters>) => void setParams(paramsOf(next));
  const clearAll = () => change(NO_FILTERS);
  const chips = useFilterChips(filters, facets);

  // What another category doesn't have leaves the URL (PRD §4.17).
  const known =
    facets && !query.isPlaceholderData
      ? knownAttrs(filters.attrs, facets.attributes)
      : filters.attrs;
  const stale = JSON.stringify(known) !== JSON.stringify(filters.attrs);
  useEffect(() => {
    if (stale) void setParams(paramsOf({ attrs: known }));
    // `known` is a new object on every render; `stale` says when it matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stale, setParams]);

  const { name, parents } = placeOf(filters.category, facets?.category);
  const title = q ? t("list.results", { q }) : (name ?? t("shell.allProducts"));
  // After a click the skeleton stood here: fade into the list. Nothing plays
  // on a first visit or on Back.
  const [fade] = useState(
    () =>
      typeof document !== "undefined" &&
      document.querySelector("[data-products-skeleton]") !== null,
  );
  const sorts = sortsFor(list.q);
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
      className={
        fade
          ? "animate-in fade-in duration-300 motion-reduce:animate-none"
          : undefined
      }
      title={title}
      parents={q ? [] : parents}
      count={
        total === undefined ? (
          !query.isError && <Skeleton className="h-3.5 w-20" />
        ) : (
          <span>
            {t.rich("list.count", {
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
            filters={filters}
            onChange={change}
            active={chips.length}
            total={total ?? 0}
            clear={clear}
          />
          <SortSheet {...sort} />
        </>
      }
      phoneChips={
        <PhoneFilterChips chips={chips} filters={filters} onChange={change} />
      }
      sidebar={
        <>
          <SidebarHeader count={chips.length}>{clear}</SidebarHeader>
          <Swap id={facets ? "ready" : query.isError ? "error" : "loading"}>
            {facets ? (
              <FilterPanel
                facets={facets}
                filters={filters}
                onChange={change}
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
        onClear={clearAll}
        query={query}
        data={cards}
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
      href: `/products?category=${c.slug}`,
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
export function ProductsSkeleton() {
  const t = useT("list");
  return (
    <div data-products-skeleton className="contents">
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      <Frame
        title={<Skeleton className="h-5 w-32 md:h-6 md:w-40" />}
        crumb={<Skeleton className="h-3.5 w-20" />}
        count={<Skeleton className="h-3.5 w-20" />}
        pills={
          <div className="border-border flex h-[47px] items-center gap-2 overflow-hidden border-b pb-3">
            {Array.from({ length: 8 }, (_, i) => (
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
        <ProductGridSkeleton />
      </Frame>
    </div>
  );
}

function Frame({
  title,
  parents,
  crumb,
  count,
  pills,
  sheet,
  phoneChips,
  sidebar,
  chips,
  className,
  children,
}: {
  title: ReactNode;
  /** The categories above, in the breadcrumb. */
  parents?: { href: string; name: string }[];
  /** In the breadcrumb, instead of the title. */
  crumb?: ReactNode;
  count: ReactNode;
  /** The sorts on desktop; the filter and sort buttons on phones. */
  pills: ReactNode;
  sheet: ReactNode;
  /** The active filters, and the desktop filters themselves. */
  phoneChips: ReactNode;
  sidebar: ReactNode;
  chips?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const t = useT("common");
  return (
    <>
      <div className="bg-background border-border sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] md:hidden">
        <div className="flex h-14 items-center gap-1 px-2">
          <Link
            href="/"
            aria-label={t("back")}
            className={buttonVariants({ variant: "icon" })}
          >
            <Ripple />
            <Icon icon={ArrowLeft01Icon} size={22} flip />
          </Link>
          <h1 className="min-w-0 flex-1 truncate pe-2 text-[17px] font-bold">
            {title}
          </h1>
        </div>
        <div className="flex gap-2 px-4 pb-2.5">{sheet}</div>
        {phoneChips}
      </div>
      <div
        className={cn(
          "mx-auto flex w-full max-w-[1320px] flex-col px-4 pt-3 md:gap-[18px] md:px-6 md:pt-[18px] md:pb-14",
          className,
        )}
      >
        <div className="max-md:hidden">
          <Breadcrumb parents={parents} page={crumb ?? title} />
        </div>
        <div className="flex items-start gap-8">
          <aside className="w-68 shrink-0 max-md:hidden">{sidebar}</aside>
          <div className="flex min-w-0 flex-1 flex-col gap-2 md:gap-3.5">
            <div className="flex items-baseline gap-3 md:h-8">
              <h1 className="min-w-0 truncate text-2xl leading-8 font-bold max-md:hidden ltr:tracking-[-0.03em]">
                {title}
              </h1>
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
