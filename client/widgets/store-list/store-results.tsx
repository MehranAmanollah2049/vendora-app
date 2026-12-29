"use client";

import { AlertCircleIcon, Store01Icon } from "@hugeicons/core-free-icons";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { Glide } from "~/components/glide";
import { useT } from "~/i18n/use-t";
import {
  StoreCard,
  StoreCardSkeleton,
} from "~/modules/stores/components/store-card";
import type { useStores } from "~/modules/stores/queries";
import { Button } from "~/ui/button";
import { hasMore, ListEnd } from "~/widgets/product-list/list-end";
import { useStoryLogos } from "~/widgets/stories/store-stories";

const GRID =
  "grid gap-3 sm:grid-cols-2 md:grid-cols-1 md:gap-4 lg:grid-cols-2 xl:grid-cols-3";
/** Full rows in every number of columns. */
const SKELETONS = 6;

/** The list itself: skeletons, cards, "nothing found" or an error. */
export function StoreResults({
  query,
  filtered,
  onClear,
}: {
  query: ReturnType<typeof useStores>;
  /** Some filter is on. */
  filtered: boolean;
  onClear: () => void;
}) {
  const t = useT();
  const stories = useStoryLogos();
  const { data, isError, isFetching, isPlaceholderData, refetch } = query;
  const pages = data?.pages ?? [];
  // Sales that changed meanwhile can bring a store back on a later page.
  const stores = [
    ...new Map(pages.flatMap((p) => p.data).map((s) => [s.slug, s])).values(),
  ];
  const first = pages[0];
  const total = first?.meta.total ?? 0;
  return (
    // The old results stay as they are until the new ones are there.
    <div aria-busy={isPlaceholderData}>
      {stories.viewer}
      <Glide
        on={
          first
            ? first.data.map((s) => s.slug).join() || `none:${filtered}`
            : isError
              ? "error"
              : "loading"
        }
      >
        {stores.length > 0 ? (
          <>
            <ul className={GRID}>
              {stores.map((store) => (
                <li key={store.slug} className="min-w-0">
                  <StoreCard
                    store={store}
                    logo={(plain) => stories.logoFor(store, 52, plain)}
                  />
                </li>
              ))}
              {hasMore(query) &&
                !query.isFetchNextPageError &&
                Array.from({ length: 3 }, (_, i) => (
                  <li key={`more-${i}`} className="min-w-0">
                    <StoreCardSkeleton />
                  </li>
                ))}
            </ul>
            <ListEnd query={query} loading={t("stores.loading")}>
              {t.rich("stores.seenAll", {
                count: total,
                n: () => <AnimatedNumber value={total} />,
              })}
            </ListEnd>
          </>
        ) : first ? (
          <EmptyState
            icon={Store01Icon}
            title={t(filtered ? "stores.noMatch" : "stores.emptyTitle")}
            description={t(
              filtered ? "stores.noMatchText" : "stores.emptyText",
            )}
            action={
              filtered && (
                <Button onClick={onClear}>{t("filters.clearFilters")}</Button>
              )
            }
          />
        ) : isError ? (
          <EmptyState
            icon={AlertCircleIcon}
            title={t("stores.loadFailed")}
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
          <StoreGridSkeleton />
        )}
      </Glide>
    </div>
  );
}

export function StoreGridSkeleton() {
  const t = useT("stores");
  return (
    <>
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      <div className={GRID}>
        {Array.from({ length: SKELETONS }, (_, i) => (
          <StoreCardSkeleton key={i} />
        ))}
      </div>
    </>
  );
}
