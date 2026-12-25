"use client";

import { RadioGroup } from "@base-ui/react/radio-group";
import {
  BubbleChatIcon,
  Clock01Icon,
  Flag02Icon,
  HelpCircleIcon,
  PencilEdit02Icon,
  StarIcon,
  ThumbsUpIcon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import Image from "next/image";
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
} from "nuqs";
import { useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { RadioRow } from "~/components/filter-controls";
import { Glide } from "~/components/glide";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { ResponsiveSelect } from "~/components/responsive-select";
import { StatusBadge, type StatusTone } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import { useMediaQuery } from "~/hooks/use-media-query";
import type { Locale } from "~/i18n/routing";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { formatDate } from "~/lib/dates";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import { useErrorText } from "~/modules/auth/use-error-text";
import { PostAuthor } from "~/modules/reviews/components/post-author";
import { RatingSummary } from "~/modules/reviews/components/rating-summary";
import { Stars } from "~/modules/reviews/components/stars";
import { useOriginal } from "~/modules/reviews/components/translated";
import type { PostProduct, PostStatus } from "~/modules/reviews/types";
import { useQuestionVote } from "~/modules/questions/queries";
import { useReportPost, useSellerPosts } from "~/modules/seller/queries";
import {
  QUESTION_FILTERS,
  REPORT_REASONS,
  STAR_FILTERS,
  type ReportReason,
  type SellerAnswer,
  type SellerPostsMeta,
  type SellerQuestion,
  type SellerReview,
} from "~/modules/seller/types";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { Tabs, TabsIndicator, TabsList, TabsTrigger } from "~/ui/tabs";
import { Textarea } from "~/ui/textarea";
import { Search } from "~/views/account/orders-view";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";
import { QuestionDialog } from "~/widgets/product-page/question-dialog";
import {
  ANSWER_NODE,
  AnswerHead,
  AnswerText,
  NODE,
  TEXT_INDENT,
  THREAD,
  TREE,
} from "~/widgets/product-page/questions";
import { PostMenu } from "~/widgets/product-page/post-menu";
import { Votes } from "~/widgets/product-page/votes";

const TABS = ["questions", "reviews"] as const;
type Tab = (typeof TABS)[number];
const params = {
  tab: parseAsStringLiteral(TABS).withDefault("questions"),
  filter: parseAsStringLiteral(QUESTION_FILTERS).withDefault("unanswered"),
  stars: parseAsStringLiteral(STAR_FILTERS).withDefault("all"),
  product: parseAsString.withDefault(""),
  q: parseAsString.withDefault(""),
  page: parseAsInteger.withDefault(1),
};
/** The panel's own breakpoint, as My offers. */
const PANEL_PHONE = "(max-width: 767.98px)";

const TONE: Record<PostStatus, StatusTone> = {
  pending: "wait",
  approved: "ok",
  rejected: "danger",
  hidden: "off",
};

/**
 * Reviews & questions (PRD §12.7, §4.15.1, boards `SellerReviews`,
 * `SellerReviewsTab`, `SellerAnswer`, `SellerReviewsEmpty` + `Mobile…`): the
 * approved questions on the store's products, answered as the store (the
 * answer waits for an admin), and the approved reviews, which the store can
 * report. Paged on desktop, more on scroll on phones.
 */
export function SellerReviewsView() {
  const t = useT("seller.reviews");
  const tn = useT("seller.nav");
  const [{ tab, filter, stars, product, q, page }, setParams] =
    useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const on = phone !== null;
  const at = phone ? null : page;
  const questions = useSellerPosts(
    "questions",
    { filter, product, q },
    at,
    on && tab === "questions",
  );
  const reviews = useSellerPosts(
    "reviews",
    { stars: stars === "all" ? "" : stars, product, q },
    at,
    on && tab === "reviews",
  );
  const query = tab === "questions" ? questions : reviews;
  const meta: SellerPostsMeta | undefined = query.data?.pages[0]?.meta;
  // Either tab's answer carries both counts and the products.
  const shared = meta ?? (questions.data ?? reviews.data)?.pages[0]?.meta;
  const rows: (SellerQuestion | SellerReview)[] =
    query.data?.pages.flatMap(
      (p): (SellerQuestion | SellerReview)[] => p.data,
    ) ?? [];
  const panel = useRef<HTMLElement>(null);
  const [answering, setAnswering] = useState<SellerQuestion | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const state = query.isError
    ? "error"
    : query.isPending
      ? "loading"
      : rows.length
        ? "ready"
        : "empty";
  const setPage = (next: number) => {
    void setParams({ page: next === 1 ? null : next });
    scrollToTop(panel.current);
  };
  const search = (className: string) => (
    <Search
      key={tab}
      q={q}
      busy={!!q && query.isFetching}
      label={t(tab === "questions" ? "searchQuestions" : "searchReviews")}
      onSearch={(next) => void setParams({ q: next || null, page: null })}
      className={className}
    />
  );
  const filtered = !!(q || product);

  return (
    <PanelPage
      title={tn("reviews")}
      back="/seller"
      heading={
        <div className="max-md:hidden">
          <h1 className="text-[26px] font-bold">{tn("reviews")}</h1>
          <p className="text-muted-foreground mt-1 text-sm">{t("intro")}</p>
        </div>
      }
    >
      <section
        ref={panel}
        aria-label={tn("reviews")}
        className="bg-background md:border-border md:mt-5 md:rounded-2xl md:border"
      >
        <Tabs
          value={tab}
          onValueChange={(value: Tab) =>
            void setParams({
              tab: value === "questions" ? null : value,
              q: null,
              product: null,
              page: null,
            })
          }
        >
          <div className="border-border flex items-stretch border-b px-2 md:gap-1 md:px-3">
            <TabsList className="relative flex flex-1 items-stretch md:flex-none md:gap-1 max-md:[&>*]:flex-1">
              {TABS.map((value) => (
                <TabButton
                  key={value}
                  value={value}
                  count={
                    shared?.counts[
                      value === "questions" ? "unanswered" : "reviews"
                    ]
                  }
                />
              ))}
              <TabsIndicator
                style={{
                  left: "calc(var(--active-tab-left) + var(--tab-inset))",
                  width: "calc(var(--active-tab-width) - 2 * var(--tab-inset))",
                }}
                className="bg-brand absolute bottom-0 h-0.5 rounded-full transition-[left,width] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] [--tab-inset:8px] motion-reduce:transition-none md:[--tab-inset:12px]"
              />
            </TabsList>
            {search("ms-auto self-center max-md:hidden")}
          </div>
        </Tabs>
        <div className="mx-4 mt-3 md:hidden">{search("w-full")}</div>

        <div className="md:border-border flex flex-wrap items-center gap-2.5 px-4 py-3 md:gap-3 md:border-b md:px-5 md:py-3.5">
          {tab === "questions" ? (
            <Segmented
              label={t("show")}
              options={QUESTION_FILTERS}
              value={filter}
              text={(value) => t(`filters.${value}`)}
              onPick={(value) =>
                void setParams({
                  filter: value === "unanswered" ? null : value,
                  page: null,
                })
              }
            />
          ) : (
            <Segmented
              label={t("stars")}
              options={STAR_FILTERS}
              value={stars}
              text={(value) => t(`starFilters.${value}`)}
              onPick={(value) =>
                void setParams({
                  stars: value === "all" ? null : value,
                  page: null,
                })
              }
            />
          )}
          <ResponsiveSelect
            size="sm"
            label={t("product")}
            value={product}
            onValueChange={(value) =>
              void setParams({ product: value || null, page: null })
            }
            options={[
              { value: "", label: t("allProducts") },
              ...(shared?.products ?? []).map((p) => ({
                value: p.id,
                label: p.title,
              })),
            ]}
            className="max-md:w-full md:w-[280px]"
          />
        </div>

        {tab === "reviews" && meta?.summary && meta.summary.count > 0 && (
          <div className="border-border border-b px-4 py-4 md:px-5 md:py-5">
            <div className="md:max-w-[380px]">
              <RatingSummary
                avg={meta.summary.avg}
                count={meta.summary.count}
                stars={meta.summary.stars}
                compact
              />
            </div>
          </div>
        )}

        <Swap
          id={`${tab}-${filter}-${stars}-${product}-${q}-${at ?? ""}-${state}`}
        >
          {state === "loading" && <PostsSkeleton />}
          {state === "error" && (
            <EmptyState
              icon={BubbleChatIcon}
              title={t("loadFailed")}
              action={
                <Button
                  variant="secondary"
                  onClick={() => void query.refetch()}
                >
                  {t("retry")}
                </Button>
              }
            />
          )}
          {state === "empty" &&
            (tab === "questions" ? (
              <EmptyState
                icon={BubbleChatIcon}
                {...(filtered || filter === "answered"
                  ? { title: t("nothing"), description: t("nothingText") }
                  : !shared?.products.length || filter === "all"
                    ? {
                        title: t("noQuestions"),
                        description: t("noQuestionsText"),
                      }
                    : {
                        title: t("caughtUp"),
                        description: t("caughtUpText"),
                      })}
              />
            ) : (
              <EmptyState
                icon={StarIcon}
                {...(filtered || stars !== "all"
                  ? { title: t("nothing"), description: t("nothingText") }
                  : {
                      title: t("noReviews"),
                      description: t("noReviewsText"),
                    })}
              />
            ))}
          {state === "ready" && (
            <ul className="flex flex-col">
              {tab === "questions"
                ? byProduct(rows as SellerQuestion[]).map((group) => (
                    <Post key={group[0].product.id} product={group[0].product}>
                      <div className="flex flex-col">
                        {group.map((x) => (
                          <QuestionItem
                            key={x.id}
                            question={x}
                            onAnswer={() => setAnswering(x)}
                          />
                        ))}
                      </div>
                    </Post>
                  ))
                : byProduct(rows as SellerReview[]).map((group) => (
                    <Post key={group[0].product.id} product={group[0].product}>
                      <div className="flex flex-col">
                        {group.map((r) => (
                          <ReviewItem
                            key={r.id}
                            review={r}
                            onReport={() => setReporting(r.id)}
                          />
                        ))}
                      </div>
                    </Post>
                  ))}
            </ul>
          )}
        </Swap>

        {state === "ready" && meta && (
          <>
            <PanelPager
              page={meta.page}
              limit={meta.limit}
              total={meta.total}
              onPage={setPage}
            />
            {phone && (
              <LoadingMore
                more={query.hasNextPage}
                busy={query.isFetching}
                onMore={() =>
                  void query.fetchNextPage({ cancelRefetch: false })
                }
              />
            )}
          </>
        )}
      </section>
      <QuestionDialog
        productId={answering?.product.id ?? ""}
        question={answering}
        open={!!answering}
        onOpenChange={(open) => !open && setAnswering(null)}
      />
      <ReportDialog reviewId={reporting} onClose={() => setReporting(null)} />
    </PanelPage>
  );
}

function TabButton({
  value,
  count,
}: {
  value: Tab;
  /** Missing while loading: a skeleton pill. */
  count: number | undefined;
}) {
  const t = useT("seller.reviews.tabs");
  const hydrated = useHydrated();
  return (
    <TabsTrigger
      value={value}
      disabled={!hydrated}
      className="text-muted-foreground hover:text-foreground data-active:text-foreground focus-visible:ring-ring relative flex h-12 shrink-0 items-center justify-center gap-[5px] rounded-sm px-2 text-[13px] font-medium whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-2 md:h-[52px] md:gap-2 md:px-3 md:text-sm"
    >
      {t(value)}
      {count === undefined ? (
        <span className="skeleton size-[18px] shrink-0 rounded-full md:size-5" />
      ) : (
        <AnimatedNumber
          value={count}
          className="pill-center bg-muted text-badge-text h-[18px] min-w-[18px] rounded-full px-[5px] text-[11px] font-bold md:h-5 md:min-w-5 md:px-1.5"
        />
      )}
    </TabsTrigger>
  );
}

/** 38px on desktop, 40px on phones, as the select beside it (PRD §12.7). */
export function Segmented<V extends string>({
  label,
  options,
  value,
  text,
  onPick,
  className,
}: {
  label: string;
  options: readonly V[];
  value: V;
  text: (value: V) => string;
  onPick: (value: V) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "bg-muted grid auto-cols-fr grid-flow-col gap-0.5 rounded-[10px] p-[3px] max-md:w-full md:inline-grid",
        className,
      )}
    >
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onPick(option)}
          className="text-muted-foreground hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground focus-visible:ring-ring h-[34px] rounded-lg px-1 text-[13px] font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-200 outline-none focus-visible:ring-2 aria-pressed:shadow-[0_1px_3px_rgb(15_16_18/0.12)] md:h-8 md:px-3"
        >
          {text(option)}
        </button>
      ))}
    </div>
  );
}

/** One post: the product it is on, then the post. */
function Post({
  product,
  children,
}: {
  product: PostProduct;
  children: ReactNode;
}) {
  return (
    <li className="border-border max-md:border-muted flex flex-col gap-4 border-t px-4 py-6 max-md:border-t-8 md:px-5 md:py-7 md:first:border-t-0">
      <Link
        href={`/p/${product.id}/${product.slug}`}
        className="text-muted-foreground hover:text-foreground flex min-w-0 items-center gap-2.5 self-start text-[13px] transition-colors duration-200"
      >
        <span className="border-muted bg-background relative size-9 shrink-0 rounded-lg border">
          {product.image && (
            <Image
              src={product.image}
              alt=""
              fill
              sizes="36px"
              draggable={false}
              className="rounded-[inherit] object-contain p-0.5"
            />
          )}
        </span>
        <span className="truncate">{product.title}</span>
      </Link>
      {children}
    </li>
  );
}

/** Posts under their product, products in the order of their newest
 * post. */
function byProduct<T extends { product: PostProduct }>(posts: T[]) {
  const groups = new Map<string, T[]>();
  for (const x of posts)
    groups.set(x.product.id, [...(groups.get(x.product.id) ?? []), x]);
  return [...groups.values()];
}

/** A question as on the product page (PRD §12.4): the rail from its icon,
 * each answer on an elbow, then "Answer this question". */
function QuestionItem({
  question: x,
  onAnswer,
}: {
  question: SellerQuestion;
  onAnswer: () => void;
}) {
  const tq = useT("questions");
  const votes = useQuestionVote(x.product.id, "question", x);
  const locale = useLocale() as Locale;
  const phone = useMediaQuery(PANEL_PHONE) === true;
  const { text, lang, toggle } = useOriginal(x, cn("pt-0.5", TEXT_INDENT));
  return (
    <article className="border-border border-t py-4 first:border-t-0 first:pt-1 last:pb-0">
      <div className={THREAD}>
        <div className="flex items-start gap-3 max-md:gap-2">
          <Icon
            icon={HelpCircleIcon}
            size={phone ? 18 : 22}
            className="text-muted-foreground mt-[7px] shrink-0 max-md:mt-[9px]"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <PostAuthor
                className="flex-1"
                name={x.author}
                photo={x.authorPhoto}
                about={formatDate(x.createdAt, locale)}
              />
              <Votes
                state={votes}
                label={(kind, count) => tq(`${kind}Question`, { count })}
                className="-me-2 shrink-0"
              />
            </div>
            <Glide on={lang ?? ""}>
              <h3 className="ps-[46px] font-sans text-sm leading-[1.6] font-normal wrap-break-word whitespace-pre-line md:text-[15px]">
                <bdi lang={lang}>{text.body}</bdi>
              </h3>
            </Glide>
            {toggle}
          </div>
        </div>
        <div className={TREE}>
          {x.answers.map((a) => (
            <AnswerItem key={a.id} productId={x.product.id} answer={a} />
          ))}
          <div
            className={cn(
              NODE,
              "flex h-(--eh) items-center [--ty:calc(var(--eh)/2)]",
            )}
          >
            <Button
              variant="secondary"
              onClick={onAnswer}
              className="h-full gap-1.5 px-3 text-[13px]"
            >
              <Icon icon={PencilEdit02Icon} size={14} />
              {tq(phone ? "answerShort" : "answer")}
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}

function AnswerItem({
  productId,
  answer: a,
}: {
  productId: string;
  answer: SellerAnswer;
}) {
  const t = useT("seller.reviews");
  const tq = useT("questions");
  const votes = useQuestionVote(productId, "answer", a);
  const locale = useLocale() as Locale;
  const { text, lang, toggle } = useOriginal(a, cn("pt-0.5", TEXT_INDENT));
  return (
    <div className={cn(ANSWER_NODE, "flex flex-col gap-1")}>
      <AnswerHead
        author={a.author}
        photo={a.authorPhoto}
        badge={a.badge}
        about={formatDate(a.createdAt, locale)}
        status={
          a.mine &&
          a.status !== "approved" && (
            <StatusBadge tone={TONE[a.status]} size="sm">
              {t(`status.${a.status}`)}
            </StatusBadge>
          )
        }
        actions={
          <span className="-me-2 flex shrink-0 items-center">
            {/* Only published posts take votes. */}
            {a.status === "approved" && (
              <Votes
                state={votes}
                label={(kind, count) => tq(`${kind}Answer`, { count })}
              />
            )}
            {a.mine && (
              <PostMenu
                productId={productId}
                kind="answer"
                id={a.id}
                body={(a.original ?? a).body}
              />
            )}
          </span>
        }
      />
      <Glide on={lang ?? ""}>
        <AnswerText body={text.body} lang={lang} />
      </Glide>
      {toggle}
      {a.mine && a.status === "pending" && (
        <span className={TEXT_INDENT}>
          <Note icon={Clock01Icon}>{t("waitNote")}</Note>
        </span>
      )}
      {a.mine && a.reason && (
        <p className="bg-brand-soft text-link-hover ms-[46px] rounded-lg px-3 py-2 text-[13px] leading-normal">
          {a.reason}
        </p>
      )}
    </div>
  );
}

function Note({
  icon,
  children,
}: {
  icon: typeof Clock01Icon;
  children: ReactNode;
}) {
  return (
    <span className="text-muted-foreground flex items-center gap-1.5 text-[13px]">
      <Icon icon={icon} size={15} className="text-faint shrink-0" />
      {children}
    </span>
  );
}

function ReviewItem({
  review: r,
  onReport,
}: {
  review: SellerReview;
  onReport: () => void;
}) {
  const t = useT();
  const locale = useLocale() as Locale;
  const { text, lang, toggle } = useOriginal(r);
  return (
    <article className="border-border flex flex-col gap-3 border-t py-4 first:border-t-0 first:pt-1 last:pb-0">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <span className="flex flex-wrap items-center gap-2 text-[13px] font-semibold">
            {r.author}
            {r.isBuyer && (
              <StatusBadge tone="ok" size="sm">
                {t("reviews.buyer")}
              </StatusBadge>
            )}
          </span>
          <small className="text-faint text-xs whitespace-nowrap">
            {formatDate(r.createdAt, locale)}
          </small>
        </div>
        <div className="flex items-center gap-2.5">
          <Stars rating={r.rating} size={15} />
          {r.isBuyer && r.variantLabel && (
            <small className="text-muted-foreground text-xs">
              {t("seller.reviews.bought", { variant: r.variantLabel })}
            </small>
          )}
        </div>
      </div>
      <Glide on={lang ?? ""} className="flex flex-col gap-1">
        <h3
          lang={lang}
          className="font-sans text-[15px] font-semibold wrap-break-word"
        >
          {text.title}
        </h3>
        <p
          lang={lang}
          className="text-badge-text text-sm leading-normal wrap-break-word"
        >
          {text.body}
        </p>
        {toggle}
      </Glide>
      <div className="text-muted-foreground border-border flex items-center gap-3 text-[13px] max-md:border-t max-md:pt-2.5">
        <span className="inline-flex items-center gap-[5px]">
          <Icon icon={ThumbsUpIcon} size={15} />
          {t("seller.reviews.helpful", { count: r.likes })}
        </span>
        <Button
          variant="ghost"
          size="sm"
          icon={<Icon icon={Flag02Icon} size={15} />}
          onClick={onReport}
          className="ms-auto"
        >
          {t("seller.reviews.report")}
        </Button>
      </div>
    </article>
  );
}

function ReportDialog({
  reviewId,
  onClose,
}: {
  reviewId: string | null;
  onClose: () => void;
}) {
  // The form stays while the dialog closes; a new review starts a new one.
  const [shown, setShown] = useState(reviewId);
  if (reviewId && reviewId !== shown) setShown(reviewId);
  return (
    <ResponsiveDialog
      open={!!reviewId}
      onOpenChange={(open) => !open && onClose()}
    >
      <ResponsiveDialogContent>
        {shown && <ReportForm key={shown} reviewId={shown} onClose={onClose} />}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

/** Gone when the dialog closes, and what was picked with it. */
function ReportForm({
  reviewId,
  onClose,
}: {
  reviewId: string;
  onClose: () => void;
}) {
  const t = useT("seller.reviews");
  const errorText = useErrorText();
  const report = useReportPost();
  const [reason, setReason] = useState<ReportReason>(REPORT_REASONS[0]);
  const [note, setNote] = useState("");
  const needsNote = reason === "other" && !note.trim();
  return (
    <>
      <ResponsiveDialogHeader title={t("reportTitle")} />
      <ResponsiveDialogBody>
        <p className="text-muted-foreground text-sm leading-[1.55]">
          {t("reportText")}
        </p>
        <p id="report-reason" className="mt-4 mb-1 text-sm font-semibold">
          {t("reason")}
        </p>
        <RadioGroup<ReportReason>
          aria-labelledby="report-reason"
          value={reason}
          onValueChange={(next) => setReason(next)}
          className="flex flex-col"
        >
          {REPORT_REASONS.map((value) => (
            <RadioRow
              key={value}
              value={value}
              checked={reason === value}
              count={1}
              label={t(`reasons.${value}`)}
            >
              <span className="flex-1 text-start">{t(`reasons.${value}`)}</span>
            </RadioRow>
          ))}
        </RadioGroup>
        <div
          className={cn(
            "grid transition-[grid-template-rows] duration-200 motion-reduce:transition-none",
            reason === "other" ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
          )}
        >
          <div className="overflow-hidden">
            <Textarea
              aria-label={t("note")}
              placeholder={t("note")}
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              tabIndex={reason === "other" ? undefined : -1}
              className="mt-3"
            />
          </div>
        </div>
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter confirm>
        <Button
          disabled={needsNote}
          loading={report.isPending}
          onClick={() =>
            report.mutate(
              {
                targetType: "review",
                targetId: reviewId,
                reason,
                ...(reason === "other" && { note: note.trim() }),
              },
              {
                onSuccess: () => {
                  onClose();
                  toast.success(t("reported"));
                },
                onError: (error) =>
                  toast.error(errorText(error), { duration: TOAST_MS.error }),
              },
            )
          }
        >
          {t("report")}
        </Button>
      </ResponsiveDialogFooter>
    </>
  );
}

function PostsSkeleton() {
  return (
    <ul aria-hidden className="flex flex-col">
      {[0, 1, 2].map((i) => (
        <li
          key={i}
          className="border-border flex flex-col gap-3 border-t p-4 first:border-t-0 md:p-5"
        >
          <div className="flex items-center gap-2.5">
            <Skeleton className="size-9 rounded-lg" />
            <Skeleton className="h-3.5 w-40" />
          </div>
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3.5 w-1/3" />
          <Skeleton className="h-8 w-24 rounded-lg" />
        </li>
      ))}
    </ul>
  );
}
