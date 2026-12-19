"use client";

import {
  AlertCircleIcon,
  PackageSearchIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { useEffect, useRef, type ComponentProps } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { Glide } from "~/components/glide";
import { Swap } from "~/components/swap";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import type { useProducts } from "~/modules/products/queries";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

import { ProductGrid, ProductGridSkeleton } from "./product-grid";

/** The list itself: skeletons, cards, "nothing found" or an error. It loads
 * the next page before its end is reached (PRD §4.17). */
export function ProductResults({
  q,
  filtered,
  onClear,
  query,
  data,
}: {
  q: string;
  /** Some filter is on. */
  filtered: boolean;
  onClear: () => void;
  query: ReturnType<typeof useProducts>;
  /** What to show: the query's, or the one before while that is drawn. */
  data: ReturnType<typeof useProducts>["data"];
}) {
  const t = useT();
  const { isError, isFetching, isPlaceholderData, refetch } = query;
  const first = data?.pages[0]?.data;
  return (
    // The old results stay as they are until the new ones are there; the
    // progress bar says that they are coming.
    <div aria-busy={isPlaceholderData || data !== query.data}>
      {/* Not a Swap: cards that are in both lists stay. */}
      <Glide
        on={
          first
            ? first.map((p) => p.id).join() || `none:${filtered}:${q}`
            : isError
              ? "error"
              : "loading"
        }
      >
        {first && first.length > 0 ? (
          <Loaded query={query} data={data} />
        ) : first && filtered ? (
          <EmptyState
            icon={PackageSearchIcon}
            title={t("filters.emptyTitle")}
            description={t("filters.emptyText")}
            action={
              <Button onClick={onClear}>{t("filters.clearFilters")}</Button>
            }
          />
        ) : first ? (
          <EmptyState
            icon={PackageSearchIcon}
            title={q ? t("list.noMatch", { q }) : t("list.emptyTitle")}
            description={t(q ? "list.noMatchText" : "list.emptyText")}
            action={
              q ? (
                <Link
                  href="/products"
                  className={buttonVariants({ variant: "primary" })}
                >
                  <Ripple />
                  {t("shell.allProducts")}
                </Link>
              ) : undefined
            }
          />
        ) : isError ? (
          <EmptyState
            icon={AlertCircleIcon}
            title={t("list.loadFailed")}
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
          <>
            <p role="status" className="sr-only">
              {t("list.loading")}
            </p>
            <ProductGridSkeleton />
          </>
        )}
      </Glide>
    </div>
  );
}

function Loaded({
  query,
  data,
}: Pick<ComponentProps<typeof ProductResults>, "query" | "data">) {
  const t = useT();
  const {
    isFetching,
    isFetchingNextPage,
    isFetchNextPageError,
    isPlaceholderData,
    fetchNextPage,
  } = query;
  const pages = data?.pages ?? [];
  // A price that changed meanwhile can bring a product back on a later page.
  const products = [
    ...new Map(pages.flatMap((p) => p.data).map((p) => [p.id, p])).values(),
  ];
  const total = pages[0]?.meta.total ?? 0;

  // Not `hasNextPage`: that is already about the list being loaded while the
  // old one is still shown.
  const more = Boolean(pages.at(-1)?.meta.nextCursor);

  const end = useRef<HTMLDivElement>(null);
  const ready =
    more &&
    data === query.data &&
    !isFetching &&
    !isFetchNextPageError &&
    !isPlaceholderData;
  useEffect(() => {
    if (!ready || !end.current) return;
    // Starts over after each page, so a tall screen keeps filling up.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry!.isIntersecting) {
          void fetchNextPage({ cancelRefetch: false });
        }
      },
      { rootMargin: "0px 0px 600px 0px" },
    );
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [ready, fetchNextPage]);

  return (
    <>
      <ProductGrid
        products={products}
        more={more && !isFetchNextPageError}
        loading={isFetchingNextPage}
      />
      <div
        ref={end}
        className="text-muted-foreground grid min-h-16 place-items-center pt-2 text-[13px]"
      >
        <Swap
          id={isFetchNextPageError ? "error" : more ? "more" : "end"}
          className="flex items-center gap-2"
        >
          {isFetchNextPageError ? (
            <>
              <span role="alert">{t("list.moreFailed")}</span>
              <Button
                variant="secondary"
                size="sm"
                loading={isFetchingNextPage}
                onClick={() => void fetchNextPage()}
              >
                {t("auth.code.retry")}
              </Button>
            </>
          ) : more ? (
            <span role="status" className="sr-only">
              {isFetchingNextPage && t("list.loading")}
            </span>
          ) : (
            <>
              <Icon icon={Tick02Icon} size={16} className="text-like" />
              <span>
                {t.rich("list.seenAll", {
                  count: total,
                  n: () => <AnimatedNumber value={total} />,
                })}
              </span>
            </>
          )}
        </Swap>
      </div>
    </>
  );
}
