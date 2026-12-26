"use client";

import { AlertCircleIcon, StarIcon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { useState } from "react";

import { EmptyState } from "~/components/empty-state";
import { Glide } from "~/components/glide";
import { StatusBadge } from "~/components/status-badge";
import { useHydrated } from "~/hooks/use-hydrated";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { readCookie } from "~/lib/api-client";
import { formatDate } from "~/lib/dates";
import { RatingSummary } from "~/modules/reviews/components/rating-summary";
import { PostAuthor } from "~/modules/reviews/components/post-author";
import { Stars } from "~/modules/reviews/components/stars";
import { useOriginal } from "~/modules/reviews/components/translated";
import {
  useReviewable,
  useStoreReviews,
  useToLogin,
} from "~/modules/reviews/queries";
import type { StoreReview } from "~/modules/reviews/types";
import type { StoreDetail } from "~/modules/stores/types";
import { Button } from "~/ui/button";
import { Skeleton } from "~/ui/skeleton";

import { StoreReviewDialog } from "./store-review-dialog";

const ROW = "border-border flex flex-col gap-2 border-t py-[18px]";

/** The "Reviews" tab: the rating and its stars, and the buyers' reviews it is
 * made of (PRD §4.15, §12.10). */
export function StoreReviews({ store }: { store: StoreDetail }) {
  const t = useT();
  const [writing, setWriting] = useState(false);
  const hydrated = useHydrated();
  const toLogin = useToLogin();
  // With its button, so the dialog opens straight into the answer.
  useReviewable(store.slug);
  const query = useStoreReviews(store.slug);
  const { data, isError, isFetching, isFetchNextPageError } = query;
  const reviews = data?.pages.flatMap((page) => page.data);
  const { total, stars } = data?.pages[0]?.meta ?? {};
  const none = total === 0 || (!data && store.rating.count === 0);

  const write = () => {
    if (readCookie("csrf_token") === undefined) toLogin();
    else setWriting(true);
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
          <div className="md:below-header-4 flex flex-col gap-3.5 md:sticky">
            <RatingSummary
              avg={store.rating.avg}
              count={total ?? store.rating.count}
              stars={stars}
            />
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
  const { rating, author, product, variantLabel } = review;
  const { text, lang, toggle } = useOriginal(review);
  return (
    <Glide on={lang ?? ""}>
      <article className={ROW}>
        <div className="flex items-center gap-2.5">
          <Stars rating={rating} />
          <h3
            dir="auto"
            lang={lang}
            className="font-sans text-[15px] font-semibold"
          >
            {text.title}
          </h3>
        </div>
        <PostAuthor
          className="-mt-1"
          name={author}
          photo={review.authorPhoto}
          badges={
            <StatusBadge tone="ok" size="sm">
              {t("buyer")}
            </StatusBadge>
          }
          about={
            <>
              {formatDate(review.createdAt, locale)} ·{" "}
              <bdi>
                {t("bought", {
                  item: [product.title, variantLabel]
                    .filter(Boolean)
                    .join(" · "),
                })}
              </bdi>
            </>
          }
        />
        <p
          dir="auto"
          lang={lang}
          className="text-sm leading-[1.6] wrap-break-word whitespace-pre-line"
        >
          {text.body}
        </p>
        {toggle}
      </article>
    </Glide>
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
          <div className="-mt-1 flex items-center gap-2.5">
            <Skeleton className="size-9 rounded-full" />
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-5 w-14 rounded-full" />
              </div>
              <Skeleton className="h-3 w-44" />
            </div>
          </div>
          <Skeleton className="h-4 w-full max-w-[560px]" />
        </div>
      ))}
    </>
  );
}
