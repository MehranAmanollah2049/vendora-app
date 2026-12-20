"use client";

import { AlertCircleIcon, StarIcon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { useState } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { Glide } from "~/components/glide";
import { StatusBadge } from "~/components/status-badge";
import { useHydrated } from "~/hooks/use-hydrated";
import { usePathname, useRouter } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { readCookie } from "~/lib/api-client";
import { formatDate } from "~/lib/dates";
import { withReturnTo } from "~/modules/auth/return-to";
import { Stars } from "~/modules/reviews/components/stars";
import { useReviewable, useStoreReviews } from "~/modules/reviews/queries";
import type { StoreReview } from "~/modules/reviews/types";
import type { StoreDetail } from "~/modules/stores/types";
import { Button } from "~/ui/button";
import { Skeleton } from "~/ui/skeleton";

import { StoreReviewDialog } from "./store-review-dialog";

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
const PERCENT = { style: "percent" } as const;
const ROW = "border-border flex flex-col gap-2 border-t py-[18px]";

/** The "Reviews" tab: the rating and its stars, and the buyers' reviews it is
 * made of (PRD §4.15, §12.10). */
export function StoreReviews({ store }: { store: StoreDetail }) {
  const t = useT();
  const [writing, setWriting] = useState(false);
  const hydrated = useHydrated();
  const router = useRouter();
  const pathname = usePathname();
  // With its button, so the dialog opens straight into the answer.
  useReviewable(store.slug);
  const query = useStoreReviews(store.slug);
  const { data, isError, isFetching, isFetchNextPageError } = query;
  const reviews = data?.pages.flatMap((page) => page.data);
  const { total, stars } = data?.pages[0]?.meta ?? {};
  const none = total === 0 || (!data && store.rating.count === 0);

  const write = () => {
    if (readCookie("csrf_token") === undefined) {
      router.push(withReturnTo("/login", pathname + window.location.search));
    } else setWriting(true);
  };
  const writeButton = (
    <Button
      variant={none ? "primary" : "secondary"}
      disabled={!hydrated}
      onClick={write}
      className="font-semibold"
    >
      {t("reviews.write")}
    </Button>
  );
  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 pt-4 md:px-6 md:pt-[26px] md:pb-14">
      {none && !isError ? (
        <EmptyState
          icon={StarIcon}
          title={t("reviews.emptyTitle")}
          description={t("reviews.emptyText", { name: store.name })}
          action={writeButton}
        />
      ) : (
        <div className="grid items-start gap-x-12 gap-y-2 md:grid-cols-[300px_minmax(0,1fr)]">
          <div className="flex flex-col gap-3.5 md:sticky md:top-4">
            <div className="flex items-end gap-2.5">
              <strong className="font-display text-[44px] leading-none font-bold ltr:tracking-[-0.03em]">
                <AnimatedNumber
                  value={store.rating.avg}
                  options={ONE_DECIMAL}
                />
              </strong>
              <div className="flex flex-col gap-1 pb-1">
                <Stars rating={store.rating.avg} size={16} />
                <span className="text-muted-foreground text-[13px]">
                  {t.rich("store.ratings", {
                    count: total ?? store.rating.count,
                    n: () => (
                      <AnimatedNumber value={total ?? store.rating.count} />
                    ),
                  })}
                </span>
              </div>
            </div>
            <dl className="flex flex-col gap-2">
              {[5, 4, 3, 2, 1].map((n) => {
                const share = total ? (stars?.[n] ?? 0) / total : 0;
                return (
                  <div
                    key={n}
                    className="text-muted-foreground grid grid-cols-[14px_1fr_40px] items-center gap-2.5 text-[13px]"
                  >
                    <dt>
                      <span className="sr-only">
                        {t("reviews.stars", { rating: n })}
                      </span>
                      <span aria-hidden>{t("reviews.number", { n })}</span>
                    </dt>
                    <dd
                      aria-hidden
                      className="bg-grouped h-1.5 overflow-hidden rounded-full"
                    >
                      <span
                        style={{ width: `${share * 100}%` }}
                        className="bg-star block h-full rounded-full transition-[width] duration-500 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
                      />
                    </dd>
                    <dd className="text-end">
                      <AnimatedNumber value={share} options={PERCENT} />
                    </dd>
                  </div>
                );
              })}
            </dl>
            {writeButton}
            <p className="text-muted-foreground text-[13px] leading-[1.55]">
              {t("reviews.storeNote", { name: store.name })}
            </p>
          </div>
          <Glide
            on={
              reviews
                ? `ready:${reviews.length}`
                : isError
                  ? "error"
                  : "loading"
            }
          >
            {reviews ? (
              <>
                {reviews.map((review) => (
                  <Review key={review.id} review={review} />
                ))}
                {query.hasNextPage && (
                  <div className="flex items-center gap-3 pt-2">
                    <Button
                      variant="secondary"
                      loading={query.isFetchingNextPage}
                      onClick={() => {
                        if (!isFetching) void query.fetchNextPage();
                      }}
                      className="h-10"
                    >
                      {t("reviews.more")}
                    </Button>
                    {isFetchNextPageError && (
                      <span role="alert" className="text-link text-[13px]">
                        {t("list.moreFailed")}
                      </span>
                    )}
                  </div>
                )}
              </>
            ) : isError ? (
              <EmptyState
                icon={AlertCircleIcon}
                title={t("reviews.loadFailed")}
                action={
                  <Button
                    variant="secondary"
                    loading={isFetching}
                    onClick={() => void query.refetch()}
                  >
                    {t("auth.code.retry")}
                  </Button>
                }
              />
            ) : (
              <ReviewsSkeleton count={Math.min(store.rating.count, 6)} />
            )}
          </Glide>
        </div>
      )}
      <StoreReviewDialog
        store={store}
        open={writing}
        onOpenChange={setWriting}
      />
    </div>
  );
}

function Review({ review }: { review: StoreReview }) {
  const t = useT("reviews");
  const locale = useLocale() as Locale;
  const { rating, title, body, author, product, variantLabel } = review;
  return (
    <article className={ROW}>
      <div className="flex items-center gap-2.5">
        <Stars rating={rating} />
        <h3 dir="auto" className="font-sans text-[15px] font-semibold">
          {title}
        </h3>
      </div>
      <p dir="auto" className="text-sm leading-[1.6] wrap-break-word">
        {body}
      </p>
      <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-[13px]">
        <span dir="auto">{author}</span>
        <StatusBadge tone="ok" size="sm">
          {t("buyer")}
        </StatusBadge>
        <span>· {formatDate(review.createdAt, locale)}</span>
        <span className="text-faint md:ms-auto">
          {t("bought", {
            item: [product.title, variantLabel].filter(Boolean).join(" · "),
          })}
        </span>
      </div>
    </article>
  );
}

function ReviewsSkeleton({ count }: { count: number }) {
  const t = useT("reviews");
  return (
    <>
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} aria-hidden className={ROW}>
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-4 w-21" />
            <Skeleton className="h-4 w-40" />
          </div>
          <Skeleton className="h-4 w-full max-w-[560px]" />
          <div className="flex gap-2">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 w-14 rounded-full" />
            <Skeleton className="h-4 w-20" />
          </div>
        </div>
      ))}
    </>
  );
}
