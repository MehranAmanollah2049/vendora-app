"use client";

import {
  BubbleChatIcon,
  Delete02Icon,
  InformationCircleIcon,
  PencilEdit02Icon,
  ThumbsDownIcon,
  ThumbsUpIcon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence } from "motion/react";
import Image from "next/image";
import { useLocale } from "next-intl";
import { parseAsInteger, parseAsStringLiteral, useQueryStates } from "nuqs";
import { useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { Glide } from "~/components/glide";
import { MovingRow } from "~/components/moving";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { StatusBadge, type StatusTone } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { TabCount } from "~/components/tab-count";
import { useHydrated } from "~/hooks/use-hydrated";
import { useMediaQuery } from "~/hooks/use-media-query";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDate } from "~/lib/dates";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import { useErrorText } from "~/modules/auth/use-error-text";
import { useDeletePost } from "~/modules/questions/queries";
import type { MyQuestion } from "~/modules/questions/types";
import { Stars } from "~/modules/reviews/components/stars";
import { useOriginal } from "~/modules/reviews/components/translated";
import { useDeleteReview, useMyPosts } from "~/modules/reviews/queries";
import type {
  MyReview,
  PostProduct,
  PostStatus,
} from "~/modules/reviews/types";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { Tabs, TabsList, TabsTrigger } from "~/ui/tabs";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";
import { QuestionDialog } from "~/widgets/product-page/question-dialog";
import { ReviewDialog } from "~/widgets/product-page/review-dialog";

const TABS = ["reviews", "questions"] as const;
type Tab = (typeof TABS)[number];
const params = {
  tab: parseAsStringLiteral(TABS).withDefault("reviews"),
  page: parseAsInteger.withDefault(1),
};
/** The panel's own breakpoint: its sidebar and pager start at `md`. */
const PANEL_PHONE = "(max-width: 767.98px)";

const TONE: Record<Exclude<PostStatus, "approved">, StatusTone> = {
  pending: "wait",
  rejected: "danger",
  hidden: "off",
};
const ANSWER_TONE = {
  admin: "danger",
  seller: "progress",
  buyer: "ok",
} as const;

const productHref = (p: PostProduct) => `/p/${p.id}/${p.slug}`;

/**
 * Account → Reviews & questions (PRD §12.6, §4.15.1, boards
 * `AccountReviews`, `AccountQuestions` and their `Mobile…`, `…Empty`): the
 * person's own posts in every status, with the admin's reason; desktop pages
 * by 20, phones load more on scroll.
 */
export function ReviewsView() {
  const t = useT();
  const [{ tab, page }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useMyPosts(tab, phone ? null : page, phone !== null);
  const { data, isPending, isError, isFetching } = query;
  const meta = data?.pages[0]?.meta;
  const counts = meta?.counts;
  const posts = data?.pages.flatMap((p) => p.data) ?? [];
  const panel = useRef<HTMLElement>(null);
  const [editing, setEditing] = useState<MyReview | null>(null);
  const [asking, setAsking] = useState<MyQuestion | null>(null);
  const [deleting, setDeleting] = useState<Deleting | null>(null);

  const state = isError
    ? "error"
    : isPending
      ? "loading"
      : posts.length
        ? "ready"
        : "empty";
  const setPage = (next: number) => {
    void setParams({ page: next === 1 ? null : next });
    scrollToTop(panel.current);
  };

  return (
    <PanelPage title={t("shell.reviews")}>
      <section
        ref={panel}
        aria-label={t("shell.reviews")}
        className="bg-background md:border-border md:mt-5 md:rounded-2xl md:border"
      >
        <Tabs
          value={tab}
          onValueChange={(value: Tab) =>
            void setParams({ tab: value, page: null })
          }
        >
          <TabsList className="border-border flex items-stretch border-b px-2 md:gap-1 md:px-3">
            {TABS.map((value) => (
              <TabButton key={value} value={value} count={counts?.[value]} />
            ))}
          </TabsList>
        </Tabs>

        <Swap id={`${tab}-${state}`}>
          {state === "loading" && (
            <div className="flex flex-col">
              {Array.from({ length: counts?.[tab] === 1 ? 1 : 2 }, (_, i) => (
                <PostSkeleton key={i} />
              ))}
            </div>
          )}
          {state === "error" && (
            <EmptyState
              icon={BubbleChatIcon}
              title={t("account.reviews.loadFailed")}
              action={
                <Button
                  variant="secondary"
                  onClick={() => void query.refetch()}
                >
                  {t("account.orders.retry")}
                </Button>
              }
            />
          )}
          {state === "empty" && (
            <EmptyState
              icon={BubbleChatIcon}
              title={t(`account.reviews.empty.${tab}`)}
              description={t(`account.reviews.emptyText.${tab}`)}
            />
          )}
          {state === "ready" && (
            <ul className="flex flex-col">
              <AnimatePresence initial={false}>
                {tab === "reviews"
                  ? (posts as MyReview[]).map((review) => (
                      <ReviewItem
                        key={review.id}
                        review={review}
                        onEdit={() => setEditing(review)}
                        onDelete={() =>
                          setDeleting({
                            kind: "review",
                            id: review.id,
                            productId: review.product.id,
                          })
                        }
                      />
                    ))
                  : (posts as MyQuestion[]).map((question) => (
                      <QuestionItem
                        key={question.id}
                        question={question}
                        onEdit={() => setAsking(question)}
                        onDelete={() =>
                          setDeleting({
                            kind: "question",
                            id: question.id,
                            productId: question.product.id,
                          })
                        }
                      />
                    ))}
              </AnimatePresence>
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
                busy={isFetching}
                onMore={() =>
                  void query.fetchNextPage({ cancelRefetch: false })
                }
              />
            )}
          </>
        )}
      </section>
      <EditDialog review={editing} onClose={() => setEditing(null)} />
      <EditQuestionDialog question={asking} onClose={() => setAsking(null)} />
      <DeleteDialog post={deleting} onClose={() => setDeleting(null)} />
    </PanelPage>
  );
}

function TabButton({ value, count }: { value: Tab; count?: number }) {
  const t = useT("account.reviews.tabs");
  const hydrated = useHydrated();
  return (
    <TabsTrigger
      value={value}
      disabled={!hydrated}
      className="group text-muted-foreground hover:text-foreground data-active:text-foreground after:bg-brand focus-visible:ring-ring relative flex h-12 min-w-0 flex-1 items-center justify-center gap-[5px] rounded-sm px-1 text-[13px] font-medium whitespace-nowrap transition-colors duration-200 outline-none after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:scale-x-0 after:rounded-full after:transition-transform after:duration-300 focus-visible:ring-2 data-active:after:scale-x-100 motion-reduce:after:transition-none md:h-[52px] md:flex-none md:gap-2 md:px-3 md:text-sm md:after:inset-x-3"
    >
      <span className="truncate">{t(value)}</span>
      {count === undefined ? (
        <span className="skeleton size-[18px] shrink-0 rounded-full md:size-5" />
      ) : (
        <TabCount
          count={count}
          className="group-data-active:bg-primary group-data-active:text-primary-foreground transition-colors duration-200"
        />
      )}
    </TabsTrigger>
  );
}

/** One post: the product's photo beside the post. */
function Row({
  product,
  children,
}: {
  product: PostProduct;
  children: ReactNode;
}) {
  return (
    <MovingRow as="li" className="border-border border-t first:border-t-0">
      <div className="grid grid-cols-[48px_minmax(0,1fr)] gap-3 p-4 md:grid-cols-[56px_minmax(0,1fr)] md:gap-4 md:p-5">
        <Link
          href={productHref(product)}
          tabIndex={-1}
          aria-hidden
          className="border-border relative size-12 rounded-[10px] border md:size-14 md:rounded-xl"
        >
          {product.image && (
            <Image
              src={product.image}
              alt=""
              fill
              sizes="56px"
              draggable={false}
              className="rounded-[inherit] object-contain p-1"
            />
          )}
        </Link>
        <div className="flex min-w-0 flex-col gap-2">
          <Link
            href={productHref(product)}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring w-fit max-w-full truncate rounded-sm text-[13px] transition-colors duration-200 outline-none focus-visible:ring-2"
          >
            {product.title}
          </Link>
          {children}
        </div>
      </div>
    </MovingRow>
  );
}

function StatusPill({ status }: { status: PostStatus }) {
  const t = useT("account.reviews.status");
  if (status === "approved") return null;
  return <StatusBadge tone={TONE[status]}>{t(status)}</StatusBadge>;
}

/** Why it isn't public, and what to do about it (PRD §4.15.1). */
function StatusNote({
  kind,
  status,
  reason,
}: {
  kind: "review" | "question";
  status: PostStatus;
  reason: string | null;
}) {
  const t = useT("account.reviews.notes");
  if (status === "approved") return null;
  return (
    <p
      className={cn(
        "flex gap-2 rounded-[10px] px-3 py-2.5 text-[13px] leading-[1.45]",
        status === "rejected"
          ? "bg-brand-soft text-link"
          : "bg-muted text-muted-foreground",
      )}
    >
      <Icon icon={InformationCircleIcon} size={16} className="mt-px shrink-0" />
      <span className="min-w-0 wrap-break-word">
        {t(`${status}.${kind}`, { reason: reason ?? "" })}
      </span>
    </p>
  );
}

/** Its counts: they aren't buttons here, the person's own post. */
function Votes({ likes, dislikes }: { likes: number; dislikes: number }) {
  const t = useT("account.reviews");
  return (
    <>
      <span
        aria-label={t("likes", { count: likes })}
        className="inline-flex items-center gap-[5px]"
      >
        <Icon icon={ThumbsUpIcon} size={16} />
        <AnimatedNumber value={likes} />
      </span>
      <span
        aria-label={t("dislikes", { count: dislikes })}
        className="inline-flex items-center gap-[5px]"
      >
        <Icon icon={ThumbsDownIcon} size={16} />
        <AnimatedNumber value={dislikes} />
      </span>
    </>
  );
}

/** Edit and Delete under a post. */
function Actions({
  onEdit,
  onDelete,
}: {
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useT("account.reviews");
  return (
    <span className="ms-auto flex gap-1">
      <Button
        variant="secondary"
        size="sm"
        icon={<Icon icon={PencilEdit02Icon} size={16} />}
        onClick={onEdit}
      >
        {t("edit")}
      </Button>
      <Button
        variant="secondary"
        size="sm"
        icon={<Icon icon={Delete02Icon} size={16} />}
        onClick={onDelete}
        className="text-link hover:bg-brand-soft"
      >
        {t("delete")}
      </Button>
    </span>
  );
}

function ReviewItem({
  review,
  onEdit,
  onDelete,
}: {
  review: MyReview;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  const locale = useLocale() as Locale;
  const { text, lang, toggle } = useOriginal(review);
  return (
    <Row product={review.product}>
      <div className="text-muted-foreground flex flex-wrap items-center gap-2.5 text-[13px]">
        <Stars rating={review.rating} size={16} />
        <span>{formatDate(review.createdAt, locale)}</span>
        {review.isBuyer && (
          <StatusBadge tone="ok" size="sm">
            {t("reviews.buyer")}
          </StatusBadge>
        )}
        <StatusPill status={review.status} />
      </div>
      <Glide on={lang ?? ""} className="flex flex-col gap-2">
        <h3 className="font-sans text-[15px] font-semibold wrap-break-word">
          <bdi lang={lang}>{text.title}</bdi>
        </h3>
        <p className="text-sm leading-[1.55] wrap-break-word whitespace-pre-line">
          <bdi lang={lang}>{text.body}</bdi>
        </p>
      </Glide>
      {toggle}
      <StatusNote kind="review" status={review.status} reason={review.reason} />
      <div className="text-muted-foreground flex items-center gap-4 text-[13px]">
        <Votes likes={review.likes} dislikes={review.dislikes} />
        <Actions onEdit={onEdit} onDelete={onDelete} />
      </div>
    </Row>
  );
}

function QuestionItem({
  question,
  onEdit,
  onDelete,
}: {
  question: MyQuestion;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  const locale = useLocale() as Locale;
  const { text, lang, toggle } = useOriginal(question);
  const { status, answer, answerCount } = question;
  return (
    <Row product={question.product}>
      <Glide on={lang ?? ""}>
        <h3 className="font-sans text-[15px] font-semibold wrap-break-word whitespace-pre-line">
          <bdi lang={lang}>{text.body}</bdi>
        </h3>
      </Glide>
      <div className="text-muted-foreground flex flex-wrap items-center gap-2.5 text-[13px]">
        <span>
          {t("account.reviews.asked", {
            date: formatDate(question.createdAt, locale),
          })}
        </span>
        <span aria-hidden>·</span>
        <span>
          {status === "pending"
            ? t("account.reviews.waiting")
            : status === "approved"
              ? answerCount
                ? t("account.reviews.answers", { count: answerCount })
                : t("account.reviews.noAnswers")
              : t("account.reviews.notPublished")}
        </span>
        <StatusPill status={status} />
      </div>
      {toggle}
      <StatusNote kind="question" status={status} reason={question.reason} />
      {answer && <BestAnswer answer={answer} />}
      <div className="text-muted-foreground flex items-center gap-4 text-[13px]">
        <Votes likes={question.likes} dislikes={question.dislikes} />
        <Actions onEdit={onEdit} onDelete={onDelete} />
      </div>
    </Row>
  );
}

function BestAnswer({ answer }: { answer: NonNullable<MyQuestion["answer"]> }) {
  const t = useT("questions");
  const locale = useLocale() as Locale;
  const { text, lang, toggle } = useOriginal(answer);
  return (
    <div className="bg-muted/50 border-border flex flex-col gap-1 rounded-[10px] border px-3 py-2.5">
      <div className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs">
        <strong className="text-foreground font-semibold" dir="auto">
          {answer.author}
        </strong>
        {answer.badge && (
          <StatusBadge tone={ANSWER_TONE[answer.badge]} size="sm">
            {t(`badges.${answer.badge}`)}
          </StatusBadge>
        )}
        <span>· {formatDate(answer.createdAt, locale)}</span>
      </div>
      <Glide on={lang ?? ""}>
        <p className="text-sm leading-[1.5] wrap-break-word whitespace-pre-line">
          <bdi lang={lang}>{text.body}</bdi>
        </p>
      </Glide>
      {toggle}
    </div>
  );
}

/** The product page's review dialog, opened on the text as written. */
function EditDialog({
  review,
  onClose,
}: {
  review: MyReview | null;
  onClose: () => void;
}) {
  // The dialog keeps its review while it closes.
  const [shown, setShown] = useState(review);
  if (review && review !== shown) setShown(review);
  if (!shown) return null;
  return (
    <ReviewDialog
      key={shown.id}
      productId={shown.product.id}
      item={{
        title: shown.product.title,
        image: shown.product.image ?? "",
        variantLabel: shown.variantLabel,
      }}
      own={shown}
      open={review !== null}
      onOpenChange={(open) => !open && onClose()}
    />
  );
}

/** The question dialog, opened on the text as written. */
function EditQuestionDialog({
  question,
  onClose,
}: {
  question: MyQuestion | null;
  onClose: () => void;
}) {
  // The dialog keeps its question while it closes.
  const [shown, setShown] = useState(question);
  if (question && question !== shown) setShown(question);
  if (!shown) return null;
  return (
    <QuestionDialog
      key={shown.id}
      productId={shown.product.id}
      question={null}
      editing={{
        kind: "question",
        id: shown.id,
        body: (shown.original ?? shown).body,
      }}
      open={question !== null}
      onOpenChange={(open) => !open && onClose()}
    />
  );
}

type Deleting = { kind: "review" | "question"; id: string; productId: string };

function DeleteDialog({
  post,
  onClose,
}: {
  post: Deleting | null;
  onClose: () => void;
}) {
  const t = useT();
  const errorText = useErrorText();
  // The words stay while it closes.
  const [shown, setShown] = useState(post);
  if (post && post !== shown) setShown(post);
  const productId = shown?.productId ?? "";
  const removeReview = useDeleteReview(productId);
  const removeQuestion = useDeletePost(productId);
  const review = shown?.kind !== "question";
  const copy = review
    ? {
        title: t("reviews.deleteTitle"),
        text: t("reviews.deleteText"),
        delete: t("reviews.delete"),
        deleted: t("reviews.deleted"),
        keep: t("reviews.keep"),
      }
    : {
        title: t("questions.questionDeleteTitle"),
        text: t("questions.questionDeleteText"),
        delete: t("questions.questionDelete"),
        deleted: t("questions.questionDeleted"),
        keep: t("questions.keep"),
      };
  const pending = removeReview.isPending || removeQuestion.isPending;
  const confirm = () => {
    if (!shown || pending) return;
    const done = {
      onSuccess: () => {
        onClose();
        toast.success(copy.deleted);
      },
      onError: (error: Error) =>
        toast.error(errorText(error), { duration: TOAST_MS.error }),
    };
    if (review) removeReview.mutate(undefined, done);
    else removeQuestion.mutate({ kind: "question", id: shown.id }, done);
  };
  return (
    <ResponsiveDialog
      open={post !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={copy.title} />
        <ResponsiveDialogBody>
          <p className="text-muted-foreground text-sm leading-[1.55]">
            {copy.text}
          </p>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter confirm>
          <Button variant="destructive" loading={pending} onClick={confirm}>
            {copy.delete}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {copy.keep}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function PostSkeleton() {
  return (
    <div
      aria-hidden
      className="border-border grid grid-cols-[48px_minmax(0,1fr)] gap-3 border-t p-4 first:border-t-0 md:grid-cols-[56px_minmax(0,1fr)] md:gap-4 md:p-5"
    >
      <Skeleton className="size-12 rounded-[10px] md:size-14 md:rounded-xl" />
      <div className="flex flex-col gap-2.5">
        <Skeleton className="h-4 w-56 max-w-full" />
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-5 w-64 max-w-full" />
        <Skeleton className="h-4 w-full" />
        <div className="flex items-center gap-4">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="ms-auto h-9 w-40" />
        </div>
      </div>
    </div>
  );
}
