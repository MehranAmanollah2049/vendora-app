"use client";

import { AnimatePresence } from "motion/react";
import { Flag02Icon, InformationCircleIcon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
} from "nuqs";
import { useRef, useState } from "react";

import { MovingRow } from "~/components/moving";
import { EmptyState } from "~/components/empty-state";
import { Glide } from "~/components/glide";
import { StatusBadge } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { useMediaQuery } from "~/hooks/use-media-query";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDateTime } from "~/lib/dates";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import { useModeration, useModerationAction } from "~/modules/admin/queries";
import {
  MODERATION_TABS,
  MODERATION_TYPES,
  type ModerationItem,
} from "~/modules/admin/types";
import { Initials } from "~/modules/auth/components/initials";
import { Stars } from "~/modules/reviews/components/stars";
import { useOriginal } from "~/modules/reviews/components/translated";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { Search } from "~/views/account/orders-view";
import { Segmented } from "~/views/seller/reviews-view";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import {
  AdminHeading,
  AutoTimer,
  listState,
  LoadError,
  Panel,
  PanelTabs,
} from "./admin-parts";
import { ReasonDialog, useConfirm } from "./product-parts";
import { PANEL_PHONE } from "./suggestions-view";

const params = {
  type: parseAsStringLiteral(MODERATION_TYPES).withDefault("review"),
  status: parseAsStringLiteral(MODERATION_TABS).withDefault("pending"),
  q: parseAsString.withDefault(""),
  page: parseAsInteger.withDefault(1),
};
/** The text column lines up under the name, past the 40px photo. */
const INDENT = "ps-[52px]";
const PRESETS = {
  review: ["rude", "links", "offTopic"],
  question: ["contact", "notQuestion"],
  answer: ["contact", "wrong"],
} as const;

/**
 * Reviews & Q&A (PRD §4.15.1, §12.8, boards `AdminModeration`,
 * `AdminModerationAnswers`, `AdminModerationRejected`, `MobileAdminModeration`
 * and their `…Empty`): every post waits here before anyone else sees it.
 * Pending: Reject (a reason) or Approve; published: Hide (a reason); hidden:
 * Show. Each decision has Undo.
 */
export function AdminModerationView() {
  const t = useT("admin.moderation");
  const [{ type, status, q, page }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useModeration(
    type,
    status,
    q,
    phone ? null : page,
    phone !== null,
  );
  const { data, isFetching } = query;
  const meta = data?.pages[0]?.meta;
  // The tabs' counts stay while another tab loads: the tabs never jump.
  const [counts, setCounts] = useState(meta?.counts);
  if (meta?.counts && meta.counts !== counts) setCounts(meta.counts);
  const rows = data?.pages.flatMap((p) => p.data) ?? [];
  const panel = useRef<HTMLElement>(null);
  const state = listState({ ...query, count: rows.length });
  const search = (
    <Search
      q={q}
      busy={!!q && isFetching}
      label={t("search")}
      onSearch={(next) => void setParams({ q: next || null, page: null })}
      className="max-md:min-w-0 max-md:flex-1"
    />
  );

  return (
    <PanelPage
      title={t("title")}
      back="/admin"
      heading={<AdminHeading title={t("title")} intro={t("intro")} />}
    >
      <Panel ref={panel} label={t("title")}>
        <PanelTabs
          value={type}
          label={t("tabsLabel")}
          onChange={(value) =>
            void setParams({
              type: value === "review" ? null : value,
              page: null,
            })
          }
          tabs={MODERATION_TYPES.map((value) => ({
            value,
            label: t(`tabs.${value}`),
            count: counts?.[value],
          }))}
          end={search}
        />
        <div className="border-border flex flex-col gap-3 border-b px-4 py-3 md:px-5">
          <div className="flex md:hidden">{search}</div>
          <Segmented
            label={t("show")}
            options={MODERATION_TABS}
            value={status}
            text={(value) => t(`filters.${value}`)}
            className="md:self-start"
            onPick={(value) =>
              void setParams({
                status: value === "pending" ? null : value,
                page: null,
              })
            }
          />
        </div>
        <Swap id={`${type}-${status}-${q}-${phone ? "" : page}-${state}`}>
          {state === "loading" && <CardsSkeleton />}
          {state === "error" && (
            <LoadError icon={Flag02Icon} onRetry={() => void query.refetch()} />
          )}
          {state === "empty" && (
            <EmptyState
              icon={Flag02Icon}
              title={t(
                q ? "noMatch" : status === "pending" ? "emptyQueue" : "empty",
              )}
              description={t(
                q
                  ? "noMatchText"
                  : status === "pending"
                    ? "emptyQueueText"
                    : "emptyText",
              )}
            />
          )}
          {state === "ready" && (
            <ul className="flex flex-col">
              <AnimatePresence initial={false}>
                {rows.map((m) => (
                  <PostCard key={m.id} post={m} />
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
              onPage={(next) => {
                void setParams({ page: next === 1 ? null : next });
                scrollToTop(panel.current);
              }}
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
      </Panel>
    </PanelPage>
  );
}

function PostCard({ post: m }: { post: ModerationItem }) {
  const t = useT("admin.moderation");
  const tr = useT();
  const locale = useLocale() as Locale;
  const action = useModerationAction(m.type, m.id);
  const [confirmDialog, confirm] = useConfirm();
  const [asking, setAsking] = useState<"reject" | "hide" | null>(null);
  const { text, lang, toggle } = useOriginal(m, INDENT);
  const question = useOriginal(m.question ?? { body: "", original: null }).text;
  const kind = t("kind", { type: m.type });
  const hidden = m.status === "hidden";
  const store = m.badge === "seller" || m.badge === "admin";
  const approve = () =>
    confirm({
      title: t("confirm.approveTitle", { kind }),
      text: t("confirm.approveText"),
      ok: t("approve"),
      run: () => action.mutateAsync({ kind: "approve" }),
      done: t(m.type === "answer" ? "approvedAnswer" : "approved"),
      undo: () => action.mutateAsync({ kind: "reopen" }),
    });
  const show = () =>
    confirm({
      title: t("confirm.showTitle", { kind }),
      text: t("confirm.showText"),
      ok: t("showPost"),
      run: () => action.mutateAsync({ kind: "show" }),
      done: t("shown"),
      undo: () =>
        action.mutateAsync({ kind: "hide", reason: m.reason ?? t("hidden") }),
    });

  return (
    <MovingRow as="li" className="border-border border-t first:border-t-0">
      <div className="flex flex-col gap-2 px-4 py-4 md:px-5">
        <div className="flex items-center gap-3 max-md:flex-wrap">
          <Initials
            name={m.author.name}
            src={m.author.avatarUrl}
            className="size-10 text-sm"
          />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5 max-md:basis-[calc(100%-52px)]">
            <b className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-semibold">
              <bdi dir="auto" className="truncate">
                {m.author.name}
              </bdi>
              {m.badge && (
                <span className="pill-center bg-muted text-badge-text h-5 rounded-full px-[7px] text-[11px] font-semibold">
                  {tr(`questions.badges.${m.badge}`)}
                </span>
              )}
              {hidden && (
                <StatusBadge tone="off" size="sm">
                  {t("filters.hidden")}
                </StatusBadge>
              )}
              {store && m.type === "answer" && (
                <small className="text-muted-foreground text-xs font-normal">
                  {t("storeAnswer")}
                </small>
              )}
            </b>
            <small className="text-muted-foreground truncate text-[13px]">
              {m.product.title} · {formatDateTime(m.createdAt, locale)}
            </small>
          </span>
          <AutoTimer
            at={m.autoAt}
            variant="pill"
            className="max-md:order-3 max-md:ms-[52px]"
          />
          {(m.status === "approved" || hidden) && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => (hidden ? show() : setAsking("hide"))}
            >
              {t(hidden ? "showPost" : "hide")}
            </Button>
          )}
        </div>
        <div
          className={cn(
            "flex flex-col gap-2",
            hidden && "[&_.post-text]:opacity-50",
          )}
        >
          {m.rating !== null && (
            <span className={INDENT}>
              <Stars rating={m.rating} size={15} />
            </span>
          )}
          {m.question && (
            <span
              dir="auto"
              className={cn(INDENT, "text-muted-foreground text-[13px]")}
            >
              {t("question", { question: question.body })}
            </span>
          )}
          <Glide on={lang ?? ""} className="flex flex-col gap-1">
            {text.title && (
              <p
                lang={lang}
                className={cn(
                  INDENT,
                  "post-text text-sm leading-normal font-semibold wrap-break-word",
                )}
              >
                {text.title}
              </p>
            )}
            <p
              lang={lang}
              className={cn(
                INDENT,
                "post-text text-sm leading-normal wrap-break-word whitespace-pre-line",
              )}
            >
              {text.body}
            </p>
          </Glide>
          {toggle}
        </div>
        {m.answerCount !== null && m.status === "approved" && (
          <small className={cn(INDENT, "text-faint text-xs")}>
            {t("answers", { count: m.answerCount })}
          </small>
        )}
        {m.reports.map((r) => (
          <p
            key={r.id}
            className="bg-brand-soft text-link-hover ms-[52px] flex items-start gap-2 rounded-lg px-3 py-2 text-[13px] leading-normal"
          >
            <Icon icon={Flag02Icon} size={15} className="mt-0.5 shrink-0" />
            <span>
              {t("reported", {
                store: r.store.name,
                reason: tr(`seller.reviews.reasons.${r.reason}`),
              })}
              {r.note && <> · {r.note}</>}
            </span>
          </p>
        ))}
        {m.reason && m.status !== "approved" && (
          <p className="text-muted-foreground ms-[52px] flex items-start gap-2 text-[13px] leading-normal">
            <Icon
              icon={InformationCircleIcon}
              size={15}
              className="text-faint mt-0.5 shrink-0"
            />
            <span>{m.reason}</span>
          </p>
        )}
        {m.status === "pending" ? (
          <span className="ms-[52px] flex gap-2 pt-1 max-md:[&>*]:flex-1">
            <Button
              variant="secondary"
              onClick={() => setAsking("reject")}
              className="text-link h-9 rounded-[10px] px-3.5"
            >
              {t("reject")}
            </Button>
            <Button onClick={approve} className="h-9 rounded-[10px] px-3.5">
              {t("approve")}
            </Button>
          </span>
        ) : (
          m.decided && (
            <small className={cn(INDENT, "text-muted-foreground text-[13px]")}>
              {t("decided", {
                status: m.status,
                name: m.decided.by ?? t("auto"),
                date: formatDateTime(m.decided.at, locale),
              })}
            </small>
          )
        )}
        {confirmDialog}
        <ReasonDialog
          open={asking !== null}
          onClose={() => setAsking(null)}
          title={t(asking === "hide" ? "hideTitle" : "rejectTitle", { kind })}
          text={asking === "hide" ? t("hideText") : undefined}
          ok={asking === "hide" ? t("hide") : undefined}
          presets={PRESETS[m.type].map((key) => t(`presets.${m.type}.${key}`))}
          run={(reason) =>
            action.mutateAsync({ kind: asking ?? "reject", reason })
          }
          done={t(asking === "hide" ? "hidden" : "rejected")}
          undo={() =>
            action.mutateAsync({ kind: asking === "hide" ? "show" : "reopen" })
          }
        />
      </div>
    </MovingRow>
  );
}

function CardsSkeleton() {
  return (
    <ul aria-hidden className="flex flex-col">
      {[0, 1, 2].map((i) => (
        <li
          key={i}
          className="border-border flex flex-col gap-2 border-t px-4 py-4 first:border-t-0 md:px-5"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex flex-1 flex-col gap-1.5">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3.5 w-56" />
            </div>
          </div>
          <div className={cn(INDENT, "flex flex-col gap-2")}>
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <div className="flex gap-2 pt-1">
              <Skeleton className="h-9 w-20 rounded-[10px]" />
              <Skeleton className="h-9 w-24 rounded-[10px]" />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
