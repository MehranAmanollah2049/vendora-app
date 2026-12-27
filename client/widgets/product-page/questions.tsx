"use client";

import { AnimatePresence } from "motion/react";
import {
  AlertCircleIcon,
  BubbleChatQuestionIcon,
  HelpCircleIcon,
  InformationCircleIcon,
  PencilEdit02Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { useState, type ReactNode } from "react";

import { MovingRow } from "~/components/moving";
import { EmptyState } from "~/components/empty-state";
import { Glide } from "~/components/glide";
import { StatusBadge, type StatusTone } from "~/components/status-badge";
import { useHydrated } from "~/hooks/use-hydrated";
import { PHONE_QUERY, useMediaQuery } from "~/hooks/use-media-query";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { readCookie } from "~/lib/api-client";
import { formatDate } from "~/lib/dates";
import { cn } from "~/lib/utils";
import type { ProductDetail } from "~/modules/products/types";
import {
  useMoreAnswers,
  useOwnQuestions,
  useProductQuestions,
  useQuestionVote,
} from "~/modules/questions/queries";
import type {
  Answer,
  AnswerBadge,
  OwnQuestions,
  Question,
} from "~/modules/questions/types";
import { useToLogin } from "~/modules/reviews/queries";
import type { Reviewable } from "~/modules/reviews/types";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";

import { QUESTIONS_ID, SECTION, SECTION_TITLE } from "./parts";
import { PostMenu } from "./post-menu";
import { QuestionDialog } from "./question-dialog";
import { PostAuthor } from "~/modules/reviews/components/post-author";
import { useOriginal } from "~/modules/reviews/components/translated";
import { Votes } from "./votes";

/** A question and its answers: one continuous line runs from just under the
 * question's icon, centred on it, to where the last elbow starts (PRD §12.4).
 * `--eh` is the last row's height. A border like the elbows, so browsers round
 * both to the same width. */
export const THREAD =
  "relative flex flex-col gap-3 [--rx:10.5px] [--tx:24px] [--eh:36px] max-md:gap-2 max-md:[--rx:8.5px] max-md:[--tx:18px] max-md:[--eh:32px] before:absolute before:start-(--rx) before:top-[33px] before:bottom-[calc(var(--eh)/2+10px)] before:border-s-[1.5px] before:border-rail max-md:before:top-[31px]";
/** Text under an author line starts under the name: photo 36px + gap 10px. */
export const TEXT_INDENT = "ps-[46px]";
/** Where the answers hang, on the line. */
export const TREE = "flex flex-col gap-3 ms-(--rx) ps-(--tx) max-md:gap-2.5";
/** A row of the tree: its elbow meets the row `--ty` from its top. */
export const NODE =
  "relative before:pointer-events-none before:absolute before:start-[calc(var(--tx)*-1)] before:top-[calc(var(--ty)-10px)] before:h-2.5 before:w-[calc(var(--tx)-8px)] before:rounded-es-[10px] before:border-s-[1.5px] before:border-b-[1.5px] before:border-rail";
/** The elbow meets the middle of the answer's 36px photo. */
export const ANSWER_NODE = cn(NODE, "[--ty:18px]");
const ROW =
  "border-border flex flex-col gap-3 border-t py-[18px] max-md:gap-2 max-md:py-3";
const BADGES: Record<NonNullable<AnswerBadge>, StatusTone> = {
  admin: "danger",
  seller: "progress",
  buyer: "ok",
};

type Item = Pick<Reviewable, "title" | "image" | "variantLabel">;

/** Questions and answers about the product (PRD §4.16, §12.4): the person's
 * own ones while they wait, then everyone's, the newest first. */
export function Questions({
  product,
  item,
}: {
  product: Pick<ProductDetail, "id" | "questionCount">;
  /** What a question would be about, as the page shows it now. */
  item: Item;
}) {
  const t = useT();
  const hydrated = useHydrated();
  const phone = useMediaQuery(PHONE_QUERY) === true;
  const toLogin = useToLogin();
  const [writing, setWriting] = useState<{
    question: { id: string; body: string } | null;
  } | null>(null);
  const own = useOwnQuestions(product.id);
  const query = useProductQuestions(product.id);
  const { data, isError, isFetching } = query;

  // A new question can move the others behind the cursor: they'd come twice.
  const questions = data && [
    ...new Map(
      data.pages.flatMap((page) => page.data).map((q) => [q.id, q]),
    ).values(),
  ];
  const count = data?.pages[0]?.meta.total ?? product.questionCount;
  const waiting = own.data?.questions.filter((q) => q.status === "pending");

  const write = (question: { id: string; body: string } | null) => {
    if (readCookie("csrf_token") === undefined) toLogin();
    else setWriting({ question });
  };
  const askButton = (className: string) => (
    <Button
      variant="secondary"
      disabled={!hydrated}
      onClick={() => write(null)}
      className={cn("font-semibold", className)}
    >
      <Icon icon={BubbleChatQuestionIcon} size={17} />
      {t("questions.ask")}
    </Button>
  );

  return (
    <section
      id={QUESTIONS_ID}
      aria-labelledby="questions-title"
      className={cn(SECTION, "order-6 md:order-none")}
    >
      <div className="flex items-center gap-4 md:items-end">
        <div className="flex flex-col gap-1">
          <h2 id="questions-title" className={SECTION_TITLE}>
            <span className="md:hidden">{t("questions.titleShort")}</span>
            <span className="max-md:hidden">{t("questions.title")}</span>
          </h2>
          <p className="text-muted-foreground text-sm max-md:hidden">
            {t("questions.intro")}
          </p>
        </div>
        {askButton(
          "ms-auto h-11 px-[18px] max-md:-my-1 max-md:h-9 max-md:gap-1.5 max-md:px-3 max-md:text-[13px]",
        )}
      </div>
      <Glide
        on={
          questions
            ? `${questions.length}:${query.isFetchingNextPage}:${waiting?.length}`
            : isError
              ? "error"
              : "loading"
        }
      >
        <AnimatePresence initial={false}>
          {waiting?.map((q) => (
            <MovingRow key={q.id}>
              <OwnQuestion productId={product.id} question={q} />
            </MovingRow>
          ))}
        </AnimatePresence>
        {isError && !data ? (
          <EmptyState
            size="sm"
            icon={AlertCircleIcon}
            title={t("questions.loadFailed")}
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
        ) : questions?.length === 0 || (!questions && count === 0) ? (
          questions &&
          !waiting?.length && (
            <EmptyState
              size="sm"
              icon={BubbleChatQuestionIcon}
              title={t("questions.emptyTitle")}
              description={t("questions.emptyText")}
            />
          )
        ) : (
          <>
            <AnimatePresence initial={false}>
              {questions?.map((question) => (
                <MovingRow key={question.id}>
                  <Thread
                    productId={product.id}
                    question={question}
                    own={own.data}
                    phone={phone}
                    onAnswer={() => write(question)}
                  />
                </MovingRow>
              ))}
            </AnimatePresence>
            {!questions || query.isFetchingNextPage ? (
              <QuestionsSkeleton count={Math.min(count, 2)} />
            ) : (
              query.hasNextPage && (
                <div className="md:border-border flex flex-col items-center gap-2 pt-3 md:mt-[18px] md:border-t md:pt-4">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      if (!isFetching) void query.fetchNextPage();
                    }}
                    className="h-10 max-md:w-full"
                  >
                    {t("questions.more")}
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
      <QuestionDialog
        productId={product.id}
        item={item}
        question={writing?.question ?? null}
        open={writing !== null}
        onOpenChange={(open) => {
          if (!open) setWriting(null);
        }}
      />
    </section>
  );
}

/** "Your question · In review" (PRD §4.15.1). */
function OwnQuestion({
  productId,
  question,
}: {
  productId: string;
  question: OwnQuestions["questions"][number];
}) {
  const t = useT();
  const { text, lang, toggle } = useOriginal(question);
  return (
    <div className="pt-1 pb-4">
      <article
        aria-label={t("questions.questionOwn")}
        className="border-border flex flex-col gap-2.5 rounded-xl border p-4"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-muted-foreground text-[13px] font-semibold">
            {t("questions.questionOwn")}
          </span>
          <StatusBadge tone="wait">{t("reviews.inReview")}</StatusBadge>
          <span className="ms-auto -me-3">
            <PostMenu
              productId={productId}
              kind="question"
              id={question.id}
              body={(question.original ?? question).body}
            />
          </span>
        </div>
        <Glide on={lang ?? ""}>
          <p className="text-[15px] leading-normal font-semibold wrap-break-word whitespace-pre-line">
            <bdi lang={lang}>{text.body}</bdi>
          </p>
        </Glide>
        {toggle}
        <Note />
      </article>
    </div>
  );
}

const Note = ({ className }: { className?: string }) => {
  const t = useT("reviews");
  return (
    <p
      className={cn(
        "bg-muted text-muted-foreground flex gap-2 rounded-lg px-3 py-2.5 text-[13px] leading-[1.45]",
        className,
      )}
    >
      <Icon icon={InformationCircleIcon} size={16} className="mt-px shrink-0" />
      {t("ownNote")}
    </p>
  );
};

function Thread({
  productId,
  question,
  own,
  phone,
  onAnswer,
}: {
  productId: string;
  question: Question;
  own: OwnQuestions | undefined;
  phone: boolean;
  onAnswer: () => void;
}) {
  const t = useT();
  const locale = useLocale() as Locale;
  const [open, setOpen] = useState(false);
  const { text, lang, toggle } = useOriginal(
    question,
    cn("pt-0.5", TEXT_INDENT),
  );
  const more = useMoreAnswers(question, open);
  const mine = (id: string) =>
    own?.questions.some((q) => q.id === id) ||
    own?.answers.some((a) => a.id === id);
  const waiting =
    own?.answers.filter(
      (a) => a.questionId === question.id && a.status === "pending",
    ) ?? [];
  // Phones show one answer until asked for more.
  const first =
    phone && !open ? question.answers.slice(0, 1) : question.answers;
  const answers = [
    ...new Map(
      [...first, ...(more.data?.pages.flatMap((p) => p.data) ?? [])].map(
        (a) => [a.id, a],
      ),
    ).values(),
  ];
  const loading = more.isFetching && (!more.data || more.isFetchingNextPage);
  const hasMore = open
    ? more.hasNextPage
    : question.answersCursor !== null ||
      answers.length < question.answers.length;
  const left = question.answerCount - answers.length;

  const votes = (
    <Votes
      state={useQuestionVote(productId, "question", question)}
      label={(kind, count) => t(`questions.${kind}Question`, { count })}
      className="-me-2"
    />
  );
  const menu = mine(question.id) && (
    <PostMenu
      productId={productId}
      kind="question"
      id={question.id}
      body={(question.original ?? question).body}
    />
  );
  return (
    <article className={ROW}>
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
                name={question.author}
                photo={question.authorPhoto}
                about={formatDate(question.createdAt, locale)}
              />
              <span className="flex shrink-0 items-center">
                {votes}
                {menu}
              </span>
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
          {waiting.map((a) => (
            <PendingAnswer key={a.id} productId={productId} answer={a} />
          ))}
          {answers.map((answer) => (
            <AnswerNode
              key={answer.id}
              productId={productId}
              answer={answer}
              mine={mine(answer.id) ?? false}
            />
          ))}
          {loading ? (
            <AnswerSkeleton />
          ) : (
            hasMore && (
              <div className={cn(NODE, "[--ty:14px]")}>
                <button
                  type="button"
                  onClick={() => {
                    if (!open) setOpen(true);
                    else if (!more.isFetching) void more.fetchNextPage();
                  }}
                  className="text-muted-foreground hover:text-foreground focus-visible:ring-ring h-7 rounded-sm text-[13px] font-medium transition-colors duration-200 outline-none focus-visible:ring-2"
                >
                  {left > 0
                    ? t("questions.moreAnswers", { count: left })
                    : t("questions.moreAnswersAny")}
                </button>
              </div>
            )
          )}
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
              {t(phone ? "questions.answerShort" : "questions.answer")}
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}

/** Who answered (photo, name and badges, the date under them) and, at the
 * end, `actions`. */
export function AnswerHead({
  author,
  photo,
  badge,
  status,
  about,
  actions,
}: {
  author: string;
  photo: string | null;
  badge: AnswerBadge;
  status?: ReactNode;
  about?: ReactNode;
  actions: ReactNode;
}) {
  const t = useT("questions");
  return (
    <div className="flex min-w-0 items-center gap-2">
      <PostAuthor
        className="flex-1"
        name={author}
        photo={photo}
        about={about}
        badges={
          <>
            {badge && (
              <StatusBadge tone={BADGES[badge]} size="sm">
                {t(`badges.${badge}`)}
              </StatusBadge>
            )}
            {status}
          </>
        }
      />
      {actions}
    </div>
  );
}

export const AnswerText = ({ body, lang }: { body: string; lang?: string }) => (
  <p
    className={cn(
      "text-sm leading-[1.6] wrap-break-word whitespace-pre-line",
      TEXT_INDENT,
    )}
  >
    <bdi lang={lang}>{body}</bdi>
  </p>
);

/** The person's own answer, "In review" (PRD §4.15.1). */
function PendingAnswer({
  productId,
  answer,
}: {
  productId: string;
  answer: OwnQuestions["answers"][number];
}) {
  const t = useT("reviews");
  const { text, lang, toggle } = useOriginal(answer, cn("pt-0.5", TEXT_INDENT));
  return (
    <div className={cn(ANSWER_NODE, "flex flex-col gap-1.5")}>
      <AnswerHead
        author={answer.author}
        photo={answer.authorPhoto}
        badge={answer.badge}
        status={
          <StatusBadge tone="wait" size="sm">
            {t("inReview")}
          </StatusBadge>
        }
        actions={
          <span className="-me-3 shrink-0">
            <PostMenu
              productId={productId}
              kind="answer"
              id={answer.id}
              body={(answer.original ?? answer).body}
            />
          </span>
        }
      />
      <Glide on={lang ?? ""}>
        <AnswerText body={text.body} lang={lang} />
      </Glide>
      {toggle}
      <Note className="ms-[46px] mt-1 py-2" />
    </div>
  );
}

function AnswerNode({
  productId,
  answer,
  mine,
}: {
  productId: string;
  answer: Answer;
  mine: boolean;
}) {
  const t = useT();
  const locale = useLocale() as Locale;
  const { text, lang, toggle } = useOriginal(answer, cn("pt-0.5", TEXT_INDENT));
  return (
    <div className={cn(ANSWER_NODE, "flex flex-col gap-1")}>
      <AnswerHead
        author={answer.author}
        photo={answer.authorPhoto}
        badge={answer.badge}
        about={formatDate(answer.createdAt, locale)}
        actions={
          <span className="-me-2 flex shrink-0 items-center">
            <Votes
              state={useQuestionVote(productId, "answer", answer)}
              label={(kind, count) => t(`questions.${kind}Answer`, { count })}
            />
            {mine && (
              <PostMenu
                productId={productId}
                kind="answer"
                id={answer.id}
                body={(answer.original ?? answer).body}
              />
            )}
          </span>
        }
      />
      <Glide on={lang ?? ""}>
        <AnswerText body={text.body} lang={lang} />
      </Glide>
      {toggle}
    </div>
  );
}

function AnswerSkeleton() {
  const t = useT("questions");
  return (
    <div className={cn(ANSWER_NODE, "flex flex-col gap-2")}>
      <p role="status" className="sr-only">
        {t("loadingAnswers")}
      </p>
      <span aria-hidden className="flex items-center gap-2.5">
        <Skeleton className="size-9 rounded-full" />
        <span className="flex flex-col gap-1.5">
          <span className="flex items-center gap-2">
            <Skeleton className="h-3 w-[70px]" />
            <Skeleton className="h-4 w-11 rounded-full" />
          </span>
          <Skeleton className="h-[11px] w-16" />
        </span>
      </span>
      <Skeleton aria-hidden className="ms-[46px] h-[11px] w-[80%]" />
      <Skeleton aria-hidden className="ms-[46px] h-[11px] w-[55%]" />
    </div>
  );
}

function QuestionsSkeleton({ count }: { count: number }) {
  const t = useT("questions");
  return (
    <>
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} aria-hidden className={ROW}>
          <div className={THREAD}>
            <div className="flex items-start gap-3 max-md:gap-2">
              <Skeleton className="mt-[7px] size-[22px] shrink-0 rounded-full max-md:mt-[9px] max-md:size-[18px]" />
              <div className="flex flex-1 flex-col gap-2">
                <div className="flex items-center gap-2.5">
                  <Skeleton className="size-9 rounded-full" />
                  <div className="flex flex-col gap-1.5">
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="h-[11px] w-16" />
                  </div>
                </div>
                <Skeleton className="ms-[46px] h-3.5 w-3/4" />
              </div>
            </div>
            <div className={TREE}>
              <AnswerSkeleton />
              <div
                className={cn(
                  NODE,
                  "flex h-(--eh) items-center [--ty:calc(var(--eh)/2)]",
                )}
              >
                <Skeleton className="h-full w-28 rounded-lg max-md:w-20" />
              </div>
            </div>
          </div>
        </div>
      ))}
    </>
  );
}
