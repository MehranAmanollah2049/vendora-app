"use client";

import { AnimatePresence } from "motion/react";
import {
  InformationCircleIcon,
  PencilEdit02Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { parseAsInteger, parseAsStringLiteral, useQueryStates } from "nuqs";
import { useRef, useState } from "react";

import { MovingRow } from "~/components/moving";
import { EmptyState } from "~/components/empty-state";
import { MoreLink } from "~/components/more-link";
import { StatusBadge, type StatusTone } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { useMediaQuery } from "~/hooks/use-media-query";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDayMonth } from "~/lib/dates";
import { scrollToTop } from "~/lib/scroll-to-top";
import {
  useAdminSuggestions,
  useSuggestionAction,
} from "~/modules/admin/queries";
import {
  SUGGESTION_TABS,
  type AdminSuggestion,
  type SuggestionTab,
} from "~/modules/admin/types";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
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
import { ReasonDialog, Thumb, useConfirm } from "./product-parts";
import { productHref } from "./products-view";

const params = {
  tab: parseAsStringLiteral(SUGGESTION_TABS).withDefault("pending"),
  page: parseAsInteger.withDefault(1),
};
export const PANEL_PHONE = "(max-width: 767.98px)";
const TONE: Record<SuggestionTab, StatusTone> = {
  pending: "wait",
  approved: "ok",
  rejected: "danger",
};
const isText = (s: Pick<AdminSuggestion, "field">) =>
  s.field === "title" || s.field === "description";

/**
 * Edit suggestions (PRD §12.8, §4.1.2, boards `AdminSuggestions`,
 * `MobileAdminSuggestions` and their `…Empty`): sellers' fixes to live
 * product pages, In review first. Each card puts the page's text now beside
 * the suggested one (tinted green); a photos or specs note is applied by
 * editing the product first.
 */
export function AdminSuggestionsView() {
  const t = useT("admin.suggestions");
  const [{ tab, page }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useAdminSuggestions(tab, phone ? null : page, phone !== null);
  const { data, isFetching } = query;
  const meta = data?.pages[0]?.meta;
  const [counts, setCounts] = useState(meta?.counts);
  if (meta?.counts && meta.counts !== counts) setCounts(meta.counts);
  const rows = data?.pages.flatMap((p) => p.data) ?? [];
  const panel = useRef<HTMLElement>(null);
  const state = listState({ ...query, count: rows.length });

  return (
    <PanelPage
      title={t("title")}
      back="/admin"
      heading={<AdminHeading title={t("title")} intro={t("intro")} />}
    >
      <Panel ref={panel} label={t("title")}>
        <PanelTabs
          value={tab}
          label={t("tabsLabel")}
          onChange={(value) =>
            void setParams({
              tab: value === "pending" ? null : value,
              page: null,
            })
          }
          tabs={SUGGESTION_TABS.map((value) => ({
            value,
            label: t(`tabs.${value}`),
            count: counts?.[value],
          }))}
        />
        <Swap id={`${tab}-${phone ? "" : page}-${state}`}>
          {state === "loading" && <CardsSkeleton />}
          {state === "error" && (
            <LoadError
              icon={PencilEdit02Icon}
              onRetry={() => void query.refetch()}
            />
          )}
          {state === "empty" && (
            <EmptyState
              icon={PencilEdit02Icon}
              title={t(tab === "pending" ? "emptyQueue" : "empty")}
              description={t(
                tab === "pending" ? "emptyQueueText" : "emptyText",
              )}
            />
          )}
          {state === "ready" && (
            <ul className="flex flex-col">
              <AnimatePresence initial={false}>
                {rows.map((s) => (
                  <SuggestionCard key={s.id} suggestion={s} />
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

function SuggestionCard({ suggestion: s }: { suggestion: AdminSuggestion }) {
  const t = useT("admin.suggestions");
  const fields = useT("seller.suggest.fields");
  const locale = useLocale() as Locale;
  const action = useSuggestionAction(s.id);
  const [confirmDialog, confirm] = useConfirm();
  const [rejecting, setRejecting] = useState(false);
  const field = fields(s.field);
  const approve = () =>
    confirm({
      title: t("confirm.approveTitle"),
      text: isText(s)
        ? t("confirm.approveText", {
            field: field.toLowerCase(),
            name: s.product.title,
          })
        : t("confirm.approveNoteText"),
      ok: t("approve"),
      run: () => action.mutateAsync({ kind: "approve" }),
      done: t(isText(s) ? "approved" : "approvedNote"),
      undo: () => action.mutateAsync({ kind: "reopen" }),
    });

  return (
    <MovingRow as="li" className="border-border border-t first:border-t-0">
      <div className="flex flex-col gap-3 p-4 md:px-5 md:py-[18px]">
        <div className="flex flex-wrap items-center gap-3 md:flex-nowrap">
          <Thumb src={s.product.image} size="xs" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5 max-md:basis-[calc(100%-64px)]">
            <b className="truncate text-sm font-semibold">{s.product.title}</b>
            <small className="text-muted-foreground truncate text-[13px]">
              <bdi>{s.store?.name ?? t("unknownStore")}</bdi> ·{" "}
              {formatDayMonth(s.createdAt, locale)}
            </small>
          </span>
          <AutoTimer
            at={s.autoAt}
            variant="pill"
            className="max-md:ms-[52px]"
          />
          {s.status === "pending" ? (
            <span className="flex gap-2 max-md:basis-full max-md:[&>*]:flex-1">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setRejecting(true)}
                className="text-link"
              >
                {t("reject")}
              </Button>
              <Button size="sm" onClick={approve}>
                {t("approve")}
              </Button>
            </span>
          ) : (
            <StatusBadge tone={TONE[s.status]}>
              {t(`status.${s.status}`)}
            </StatusBadge>
          )}
        </div>
        <span className="text-[13px] font-semibold">{field}</span>
        {isText(s) ? (
          <div className="grid gap-3 md:grid-cols-2">
            <Diff label={t("now")} text={s.now ?? ""} />
            <Diff label={t("suggested")} text={s.text} suggested />
          </div>
        ) : (
          <>
            <Diff label={t("note")} text={s.text} suggested />
            {s.status === "pending" && (
              <span className="self-start">
                <MoreLink href={`${productHref(s.product.id)}/edit`}>
                  {t("editProduct")}
                </MoreLink>
              </span>
            )}
          </>
        )}
        {s.reason && (
          <p className="text-muted-foreground flex items-start gap-2 text-[13px] leading-normal">
            <Icon
              icon={InformationCircleIcon}
              size={15}
              className="text-faint mt-0.5 shrink-0"
            />
            <span>{s.reason}</span>
          </p>
        )}
        {confirmDialog}
        <ReasonDialog
          open={rejecting}
          onClose={() => setRejecting(false)}
          title={t("rejectTitle")}
          presets={[t("presets.spec"), t("presets.correct")]}
          run={(reason) => action.mutateAsync({ kind: "reject", reason })}
          done={t("rejected")}
          undo={() => action.mutateAsync({ kind: "reopen" })}
        />
      </div>
    </MovingRow>
  );
}

/** "Now" in grey, "Suggested" tinted green (board `AdminSuggestions`). */
function Diff({
  label,
  text,
  suggested,
}: {
  label: string;
  text: string;
  suggested?: boolean;
}) {
  return (
    <div
      className={
        suggested
          ? "bg-suggested text-suggested-text rounded-xl px-3.5 py-3 text-sm leading-normal"
          : "bg-muted text-muted-foreground rounded-xl px-3.5 py-3 text-sm leading-normal"
      }
    >
      <small className="mb-1 block text-xs font-semibold">{label}</small>
      <p dir="auto" className="break-words whitespace-pre-line">
        {text}
      </p>
    </div>
  );
}

function CardsSkeleton() {
  return (
    <ul aria-hidden className="flex flex-col">
      {[0, 1, 2].map((i) => (
        <li
          key={i}
          className="border-border flex flex-col gap-3 border-t p-4 first:border-t-0 md:px-5 md:py-[18px]"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-[10px]" />
            <div className="flex flex-1 flex-col gap-1.5">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3.5 w-28" />
            </div>
            <Skeleton className="h-8 w-40 rounded-lg max-md:hidden" />
          </div>
          <Skeleton className="h-3.5 w-16" />
          <div className="grid gap-3 md:grid-cols-2">
            <Skeleton className="h-[72px] rounded-xl" />
            <Skeleton className="h-[72px] rounded-xl" />
          </div>
        </li>
      ))}
    </ul>
  );
}
