"use client";

import { AlertCircleIcon, PackageSearchIcon } from "@hugeicons/core-free-icons";
import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { Glide } from "~/components/glide";
import { useAtNow } from "~/hooks/use-now";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import type { useProducts } from "~/modules/products/queries";
import { Button, buttonVariants } from "~/ui/button";
import { Ripple } from "~/ui/ripple";

import { isOver } from "~/modules/products/live-deals";
import { hasMore, ListEnd } from "./list-end";
import { ProductGrid, ProductGridSkeleton } from "./product-grid";

/** The list itself: skeletons, cards, "nothing found" or an error. It loads
 * the next page before its end is reached (PRD §4.17). */
export function ProductResults({
  q,
  filtered,
  deals,
  onClear,
  onClearSearch,
  query,
}: {
  q: string;
  /** Some filter is on. */
  filtered: boolean;
  deals: boolean;
  onClear: () => void;
  /** Where the search is the list's own, not the whole shop's. */
  onClearSearch?: () => void;
  query: ReturnType<typeof useProducts>;
}) {
  const t = useT();
  const { data, isError, isFetching, isPlaceholderData, refetch } = query;
  // The fresh answer takes an ended deal out; this is for when none comes.
  const ended = useAtNow(
    (now) =>
      (data?.pages ?? [])
        .flatMap((page) => page.data)
        .filter((p) => isOver(p.saleEndsAt, now))
        .map((p) => p.id)
        .join(),
    "",
  ).split(",");
  const first = data?.pages[0]?.data.filter((p) => !ended.includes(p.id));
  return (
    // The old results stay as they are until the new ones are there; the
    // progress bar says that they are coming.
    <div aria-busy={isPlaceholderData}>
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
          <Loaded query={query} ended={ended} />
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
            title={
              q
                ? t("list.noMatch", { q })
                : t(deals ? "deals.emptyTitle" : "list.emptyTitle")
            }
            description={t(
              q
                ? "list.noMatchText"
                : deals
                  ? "deals.emptyText"
                  : "list.emptyText",
            )}
            action={
              q && onClearSearch ? (
                <Button onClick={onClearSearch}>{t("list.clearSearch")}</Button>
              ) : q || deals ? (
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
            <ProductGridSkeleton deals={deals} />
          </>
        )}
      </Glide>
    </div>
  );
}

function Loaded({
  query,
  ended,
}: {
  query: ReturnType<typeof useProducts>;
  ended: string[];
}) {
  const t = useT();
  const { data, isFetchingNextPage, isFetchNextPageError } = query;
  const pages = data?.pages ?? [];
  // A price that changed meanwhile can bring a product back on a later page.
  const products = [
    ...new Map(pages.flatMap((p) => p.data).map((p) => [p.id, p])).values(),
  ].filter((p) => !ended.includes(p.id));
  const total = pages[0]?.meta.total ?? 0;

  return (
    <>
      <ProductGrid
        products={products}
        more={hasMore(query) && !isFetchNextPageError}
        loading={isFetchingNextPage}
      />
      <ListEnd query={query} loading={t("list.loading")}>
        {t.rich("list.seenAll", {
          count: total,
          n: () => <AnimatedNumber value={total} />,
        })}
      </ListEnd>
    </>
  );
}
