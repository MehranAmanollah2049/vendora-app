"use client";

import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { useQueryStates } from "nuqs";
import { useState, type ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { Breadcrumb } from "~/components/breadcrumb";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import {
  listOf,
  listParsers,
  sortsFor,
  type ProductSort,
} from "~/modules/products/params";
import { useProducts } from "~/modules/products/queries";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { ProductGridSkeleton } from "~/widgets/product-list/product-grid";
import { ProductResults } from "~/widgets/product-list/product-results";
import { SortPills, SortSheet } from "~/widgets/product-list/sort-control";

/** `/products` (PRD §12.3, boards `Products` and `MobileProducts`), also the
 * search results. The filters join in 4B. */
export function ProductsView() {
  const t = useT();
  const [params, setParams] = useQueryStates(listParsers);
  const list = listOf(params);
  const query = useProducts(list);
  const total = query.data?.pages[0]?.meta.total;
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
  return (
    <Frame
      className={
        fade
          ? "animate-in fade-in duration-300 motion-reduce:animate-none"
          : undefined
      }
      title={list.q ? t("list.results", { q: list.q }) : t("shell.allProducts")}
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
      sheet={<SortSheet {...sort} />}
    >
      <ProductResults q={list.q} query={query} />
    </Frame>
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
        sheet={<Skeleton className="h-10 flex-1 rounded-lg" />}
      >
        <ProductGridSkeleton />
      </Frame>
    </div>
  );
}

function Frame({
  title,
  crumb,
  count,
  pills,
  sheet,
  className,
  children,
}: {
  title: ReactNode;
  /** In the breadcrumb, instead of the title. */
  crumb?: ReactNode;
  count: ReactNode;
  /** The sorts, on desktop and on phones. */
  pills: ReactNode;
  sheet: ReactNode;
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
      </div>
      <div
        className={cn(
          "mx-auto flex w-full max-w-[1320px] flex-col px-4 pt-3 md:gap-[18px] md:px-6 md:pt-[18px] md:pb-14",
          className,
        )}
      >
        <div className="max-md:hidden">
          <Breadcrumb page={crumb ?? title} />
        </div>
        <div className="flex flex-col gap-2 md:gap-3.5">
          <div className="flex items-baseline gap-3 md:h-8">
            <h1 className="min-w-0 truncate text-2xl leading-8 font-bold max-md:hidden ltr:tracking-[-0.03em]">
              {title}
            </h1>
            <div className="text-muted-foreground flex h-5 shrink-0 items-center text-[13px] md:text-sm">
              {count}
            </div>
          </div>
          <div className="max-md:hidden">{pills}</div>
          {children}
        </div>
      </div>
    </>
  );
}
