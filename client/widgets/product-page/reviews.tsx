"use client";

import { AnimatePresence } from "motion/react";
import {
  AiMagicIcon,
  AlertCircleIcon,
  HelpCircleIcon,
  InformationCircleIcon,
  PencilEdit02Icon,
  StarIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { useQueryStates } from "nuqs";
import { useState } from "react";

import { MovingRow } from "~/components/moving";
import { BusyMark } from "~/components/busy-mark";
import { Collapse } from "~/components/collapse";
import { EmptyState } from "~/components/empty-state";
import { Glide } from "~/components/glide";
import { ResponsiveSelect } from "~/components/responsive-select";
import { StatusBadge } from "~/components/status-badge";
import { useHydrated } from "~/hooks/use-hydrated";
import { PHONE_QUERY, useMediaQuery } from "~/hooks/use-media-query";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { readCookie } from "~/lib/api-client";
import { formatDate } from "~/lib/dates";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import type { ProductDetail } from "~/modules/products/types";
import { RatingSummary } from "~/modules/reviews/components/rating-summary";
import { PostAuthor } from "~/modules/reviews/components/post-author";
import { Stars } from "~/modules/reviews/components/stars";
import {
  REVIEW_SORTS,
  reviewParsers,
  STARS,
  type ReviewSort,
} from "~/modules/reviews/params";
import {
  useOwnReviews,
  useProductReviews,
  useReviewVote,
  useToLogin,
} from "~/modules/reviews/queries";
import type {
  OwnReviews,
  ProductReview,
  Reviewable,
} from "~/modules/reviews/types";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { SortPills } from "~/widgets/product-list/sort-control";

import { Clamp } from "./clamp";
import { REVIEWS_ID, SECTION, SECTION_TITLE, SUMMARY_ID } from "./parts";
import { PostMenu } from "./post-menu";
import { ReviewDialog } from "./review-dialog";
import { useOriginal } from "~/modules/reviews/components/translated";
import { Votes } from "./votes";

/** Phones: three lines of the text, then "Read more". */
const LINES = 67;
const ROW =
  "border-border flex flex-col gap-2 border-t py-3.5 md:gap-2.5 md:py-5";
const SAYS = {
  yes: { icon: ThumbsUpIcon, className: "text-like" },
  unsure: { icon: HelpCircleIcon, className: "text-fair-text" },
  no: { icon: ThumbsDownIcon, className: "text-link" },
};

/** What people say about the product (PRD §4.15, §12.4): the rating, the
 * person's own review while it waits, and everyone's. */
export function Reviews({
  product,
  item,
}: {
  product: Pick<ProductDetail, "id" | "rating" | "reviewSummary">;
  /** What a review would be about, as the page shows it now. */
  item: Pick<Reviewable, "title" | "image" | "variantLabel">;
}) {
  const t = useT();
  const locale = useLocale() as Locale;
  const hydrated = useHydrated();
  const phone = useMediaQuery(PHONE_QUERY);
  const toLogin = useToLogin();
  const [writing, setWriting] = useState(false);
  const [{ reviews: sort, stars }, setParams] = useQueryStates(reviewParsers);
  const own = useOwnReviews(product.id);
  const query = useProductReviews(product.id, {
    sort,
    stars,
    limit: phone === null ? null : phone ? 2 : 3,
  });
  const { data, isError, isFetching, isPlaceholderData } = query;

  const meta = data?.pages[0]?.meta;
  // A vote can move a review behind the cursor: it would come twice.
  const reviews = data && [
    ...new Map(
      data.pages.flatMap((page) => page.data).map((r) => [r.id, r]),
    ).values(),
  ];
  const count = meta?.total ?? product.rating.count;
  const none = count === 0;
  const mine = own.data?.review ?? null;
  const asking = own.isFetching && !own.data;

  const write = async () => {
    if (readCookie("csrf_token") === undefined) return toLogin();
    // Never an empty form over a review that just couldn't be loaded.
    if (!own.data && !(await own.refetch()).data) return;
    setWriting(true);
  };
  const writeButton = (className?: string) => (
    <Button
      variant="secondary"
      disabled={!hydrated || asking}
      onClick={() => void write()}
      className={cn("font-semibold", className)}
    >
      <Icon icon={PencilEdit02Icon} size={17} />
      {t(mine ? "reviews.edit" : "reviews.write")}
    </Button>
  );
  const sorts = REVIEW_SORTS.map((value) => ({
    value,
    label: t(`reviews.sorts.${value}`),
  }));
  const pickSort = (next: ReviewSort) => void setParams({ reviews: next });

  return (
    <section
      id={REVIEWS_ID}
      aria-labelledby="reviews-title"
      className={cn(SECTION, "order-6 md:order-none")}
    >
      <div className="flex items-center gap-4">
        <h2
          id="reviews-title"
          className={cn(SECTION_TITLE, "flex items-center gap-2")}
        >
          {t("product.reviews")}
          <BusyMark on={isPlaceholderData} size={16} />
        </h2>
        {!none && (
          <div className="-my-1 ms-auto md:hidden">
            {writeButton("h-9 gap-1.5 px-3 text-[13px]")}
          </div>
        )}
      </div>
      <div
        className={cn(
          "grid gap-x-8 gap-y-3",
          !none &&
            "items-start md:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)]",
        )}
      >
        {!none && (
          <div className="md:below-header-16 flex flex-col gap-4 md:sticky">
            <RatingSummary
              avg={meta?.avg ?? product.rating.avg}
              count={count}
              stars={meta?.stars}
              compact
            />
            <div className="grid max-md:hidden">{writeButton()}</div>
          </div>
        )}
        <div className="min-w-0">
          {product.reviewSummary && (
            <ReviewSummary summary={product.reviewSummary} />
          )}
          {!none && (
            <div className="flex flex-wrap items-center gap-2 pb-3">
              <SortPills
                sorts={sorts}
                value={sort}
                onChange={pickSort}
                className="flex-1 border-b-0 pb-0 max-md:hidden"
              />
              <div className="flex-1 md:hidden">
                <ResponsiveSelect
                  size="sm"
                  label={t("list.sortBy")}
                  options={sorts}
                  value={sort}
                  onValueChange={(next) => pickSort(next as ReviewSort)}
                  className="text-sm"
                />
              </div>
              <div className="max-md:flex-1 md:w-36">
                <ResponsiveSelect
                  size="sm"
                  label={t("reviews.filter")}
                  options={[
                    { value: "all", label: t("reviews.allStars") },
                    ...STARS.map((n) => ({
                      value: String(n),
                      label: t("reviews.starCount", {
                        n,
                        count: formatNumber(meta?.stars[n] ?? 0, locale),
                      }),
                      disabled: meta?.stars[n] === 0 && stars !== n,
                    })),
                  ]}
                  value={String(stars ?? "all")}
                  onValueChange={(next) =>
                    void setParams({
                      stars: STARS.find((n) => String(n) === next) ?? null,
                    })
                  }
                  className="text-sm md:h-[34px]!"
                />
              </div>
            </div>
          )}
          <Collapse show={mine?.status === "pending"}>
            {mine && (
              <OwnReview
                productId={product.id}
                review={mine}
                onEdit={() => void write()}
              />
            )}
          </Collapse>
          <Glide
            on={
              reviews
                ? `${sort}:${stars}:${reviews.length}:${query.isFetchingNextPage}`
                : isError
                  ? "error"
                  : "loading"
            }
          >
            {isError && !data ? (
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
            ) : none ? (
              <EmptyState
                icon={StarIcon}
                title={t("reviews.emptyTitle")}
                description={t("reviews.productEmpty")}
                action={writeButton()}
              />
            ) : reviews?.length === 0 ? (
              <EmptyState
                icon={StarIcon}
                title={t("reviews.noMatch", { n: stars ?? 0 })}
                action={
                  <Button
                    variant="secondary"
                    onClick={() => void setParams({ stars: null })}
                  >
                    {t("reviews.showAll")}
                  </Button>
                }
              />
            ) : (
              <>
                <AnimatePresence initial={false}>
                  {reviews?.map((review) => (
                    <MovingRow key={review.id}>
                      <Review productId={product.id} review={review} />
                    </MovingRow>
                  ))}
                </AnimatePresence>
                {!reviews || query.isFetchingNextPage ? (
                  <ReviewsSkeleton count={Math.min(count, phone ? 2 : 3)} />
                ) : (
                  query.hasNextPage && (
                    <div className="md:border-border flex flex-col items-center gap-2 md:border-t md:pt-4">
                      <Button
                        variant="secondary"
                        onClick={() => {
                          if (!isFetching) void query.fetchNextPage();
                        }}
                        className="h-10 max-md:w-full"
                      >
                        {t("reviews.more")}
                      </Button>
                      {query.isFetchNextPageError && (
                        <span role="alert" className="text-link text-[13px]">
                          {t("list.moreFailed")}
                        </span>
                      )}
                    </div>
                  )
                )}
              </>
            )}
          </Glide>
        </div>
      </div>
      <ReviewDialog
        productId={product.id}
        item={item}
        own={mine}
        open={writing}
        onOpenChange={setWriting}
      />
    </section>
  );
}

/** What the reviews say, written by AI (PRD §4.15.2). The rating row's
 * "Review summary" pill scrolls here. */
function ReviewSummary({
  summary: { text, count },
}: {
  summary: NonNullable<ProductDetail["reviewSummary"]>;
}) {
  const t = useT("reviews");
  return (
    <aside
      id={SUMMARY_ID}
      aria-labelledby="review-summary-title"
      className="bg-ai-card mb-3 flex scroll-mt-[calc(68px+env(safe-area-inset-top))] flex-col gap-1.5 rounded-xl p-3 md:mb-4 md:scroll-mt-20 md:p-4"
    >
      <h3
        id="review-summary-title"
        className="text-ai flex items-center gap-1.5 font-sans text-[13px] font-semibold md:text-sm"
      >
        <Icon icon={AiMagicIcon} size={16} />
        {t("summary")}
      </h3>
      <p className="text-ai-text text-[13px] leading-[1.55] wrap-break-word md:text-sm">
        <bdi>{text}</bdi>
      </p>
      <p className="text-faint text-xs">{t("summaryBy", { count })}</p>
    </aside>
  );
}

/** The person's own, until an admin has checked it (PRD §4.15.1). */
function OwnReview({
  productId,
  review,
  onEdit,
}: {
  productId: string;
  review: NonNullable<OwnReviews["review"]>;
  onEdit: () => void;
}) {
  const t = useT("reviews");
  const { text, lang, toggle } = useOriginal(review);
  return (
    <div className="pt-1 pb-4">
      <article
        aria-label={t("own")}
        className="border-border flex flex-col gap-2.5 rounded-xl border p-4"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-muted-foreground text-[13px] font-semibold">
            {t("own")}
          </span>
          <StatusBadge tone="wait">{t("inReview")}</StatusBadge>
          <span className="ms-auto -me-3">
            <PostMenu
              productId={productId}
              kind="review"
              id={review.id}
              onEdit={onEdit}
            />
          </span>
        </div>
        <Stars rating={review.rating} size={16} />
        <Glide on={lang ?? ""} className="flex flex-col gap-2.5">
          <h3 className="font-sans text-[15px] font-semibold wrap-break-word">
            <bdi lang={lang}>{text.title}</bdi>
          </h3>
          <p className="text-sm leading-[1.55] wrap-break-word whitespace-pre-line">
            <bdi lang={lang}>{text.body}</bdi>
          </p>
        </Glide>
        {toggle}
        <p className="bg-muted text-muted-foreground flex gap-2 rounded-lg px-3 py-2.5 text-[13px] leading-[1.45]">
          <Icon
            icon={InformationCircleIcon}
            size={16}
            className="mt-px shrink-0"
          />
          {t("ownNote")}
        </p>
      </article>
    </div>
  );
}

function Review({
  productId,
  review,
}: {
  productId: string;
  review: ProductReview;
}) {
  const t = useT();
  const locale = useLocale() as Locale;
  const { text, lang, toggle } = useOriginal(review);
  const { rating, recommend, title, body, author, variantLabel, store } = text;
  const says = recommend && SAYS[recommend];
  const points = [
    ...text.pros.map((text) => ({ text, sign: "+", tone: "text-like" })),
    ...text.cons.map((text) => ({ text, sign: "−", tone: "text-link" })),
  ];
  const about = [
    formatDate(review.createdAt, locale),
    variantLabel,
    store && t("reviews.from", { name: store }),
  ].filter(Boolean);
  return (
    <Glide on={lang ?? ""}>
      <article className={ROW}>
        <div className="flex items-start gap-2">
          <div className="flex min-w-0 flex-1 gap-x-2.5 gap-y-1 max-md:flex-col md:items-center md:self-center">
            <Stars rating={rating} size={14} />
            <h3 className="min-w-0 font-sans text-sm font-semibold wrap-break-word md:text-[15px]">
              <bdi lang={lang}>{title}</bdi>
            </h3>
          </div>
          <Votes
            state={useReviewVote(productId, review)}
            label={(kind, count) => t(`reviews.${kind}`, { count })}
            title={t("reviews.helpful")}
            className="text-muted-foreground -me-2 shrink-0 text-[13px] max-md:-mt-[9px]"
          />
        </div>
        <PostAuthor
          className="-mt-1"
          name={author}
          photo={review.authorPhoto}
          badges={
            review.isBuyer && (
              <StatusBadge tone="ok" size="sm">
                {t("reviews.buyer")}
              </StatusBadge>
            )
          }
          about={about.map((part, i) => (
            <span key={part}>
              {i > 0 && " · "}
              <bdi>{part}</bdi>
            </span>
          ))}
        />
        {says && (
          <span
            className={cn(
              "flex items-center gap-1.5 text-[13px] font-medium",
              says.className,
            )}
          >
            <Icon icon={says.icon} size={15} />
            {t(`reviews.says.${recommend}`)}
          </span>
        )}
        <Clamp
          height={LINES}
          more={t("product.readMore")}
          layout={(content, button) => (
            <>
              {content}
              {button}
            </>
          )}
        >
          <p className="text-sm leading-[1.6] wrap-break-word whitespace-pre-line">
            <bdi lang={lang}>{body}</bdi>
          </p>
        </Clamp>
        {points.length > 0 && (
          <ul className="flex flex-col gap-1 text-[13px] md:text-sm">
            {points.map(({ text, sign, tone }) => (
              <li key={sign + text} className="flex gap-2">
                <b aria-hidden className={cn("w-2.5 shrink-0", tone)}>
                  {sign}
                </b>
                <span className="sr-only">
                  {t(sign === "+" ? "reviews.pros" : "reviews.cons")}:
                </span>
                <bdi lang={lang} className="min-w-0 wrap-break-word">
                  {text}
                </bdi>
              </li>
            ))}
          </ul>
        )}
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
          <div className="flex items-center gap-2">
            <div className="flex flex-1 gap-x-2.5 gap-y-1 max-md:flex-col md:items-center">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-4 w-2/5" />
            </div>
            <Skeleton className="h-7 w-11" />
            <Skeleton className="h-7 w-11" />
          </div>
          <div className="flex items-center gap-2.5">
            <Skeleton className="size-9 rounded-full" />
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-5 w-14 rounded-full" />
              </div>
              <Skeleton className="h-3 w-44" />
            </div>
          </div>
          <Skeleton className="h-3.5 w-40" />
          <div className="flex flex-col gap-2 py-1">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        </div>
      ))}
    </>
  );
}
