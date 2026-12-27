"use client";

import { AnimatePresence } from "motion/react";
import {
  ArrowRight01Icon,
  InformationCircleIcon,
  SecurityCheckIcon,
  UserCheck01Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { parseAsInteger, parseAsStringLiteral, useQueryStates } from "nuqs";
import { useRef, useState, type ReactNode } from "react";

import { MovingRow } from "~/components/moving";
import { EmptyState } from "~/components/empty-state";
import { StatusBadge } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { Link } from "~/i18n/navigation";
import { useMediaQuery } from "~/hooks/use-media-query";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { appUrl } from "~/lib/app-url";
import { formatDayTime } from "~/lib/dates";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import { Initials } from "~/modules/auth/components/initials";
import { useAdminRequests, useRequestAction } from "~/modules/admin/queries";
import {
  REQUEST_TYPES,
  type AdminRequest,
  type RequestType,
} from "~/modules/admin/types";
import { StoreLogo } from "~/modules/stores/components/store-logo";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { Ripple } from "~/ui/ripple";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/ui/tooltip";
import { RowsSkeleton } from "~/views/seller/shipments-view";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import {
  AdminHeading,
  AutoTimer,
  listState,
  LoadError,
  Panel,
  PanelTabs,
  Row,
} from "./admin-parts";
import { ReasonDialog, useConfirm } from "./product-parts";
import { PANEL_PHONE } from "./suggestions-view";
import { userHref } from "./users-view";

const params = {
  type: parseAsStringLiteral(REQUEST_TYPES).withDefault("seller"),
  page: parseAsInteger.withDefault(1),
};
const TH = "text-muted-foreground h-11 px-3 text-start text-xs font-medium";
const TD = "border-border h-[72px] border-t px-3 align-middle";
/** "https://vendora.app/stores/x" → "vendora.app/stores/x". */
const storeLink = (slug: string) =>
  appUrl(`/stores/${slug}`).replace(/^https?:\/\//, "");

/**
 * Requests (PRD §4.23, §12.8, boards `AdminRequests`, `MobileAdminRequests`
 * and their `…Empty`): people who want to sell, help run Vendora or close
 * their store. Waiting cards first (Reject asks why, Approve asks first),
 * then what was decided.
 */
export function AdminRequestsView() {
  const t = useT("admin.requests");
  const [{ type, page }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const on = phone !== null;
  const waiting = useAdminRequests(type, "pending", null, on);
  const decided = useAdminRequests(type, "decided", phone ? null : page, on);
  const meta = waiting.data?.pages[0]?.meta;
  const [counts, setCounts] = useState(meta?.counts);
  if (meta?.counts && meta.counts !== counts) setCounts(meta.counts);
  const cards = waiting.data?.pages.flatMap((p) => p.data) ?? [];
  const rows = decided.data?.pages.flatMap((p) => p.data) ?? [];
  const doneMeta = decided.data?.pages[0]?.meta;
  const state = listState({ ...waiting, count: cards.length });
  const panel = useRef<HTMLElement>(null);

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
              type: value === "seller" ? null : value,
              page: null,
            })
          }
          tabs={REQUEST_TYPES.map((value) => ({
            value,
            label: t(`tabs.${value}`),
            count: counts?.[value],
          }))}
        />
        <Swap id={`${type}-${state}`}>
          {state === "loading" && <CardsSkeleton />}
          {state === "error" && (
            <LoadError
              icon={UserCheck01Icon}
              onRetry={() => void waiting.refetch()}
            />
          )}
          {state === "empty" && (
            <EmptyState
              icon={UserCheck01Icon}
              title={t("empty")}
              description={t("emptyText")}
            />
          )}
          {state === "ready" && (
            <ul className="flex flex-col">
              <AnimatePresence initial={false}>
                {cards.map((r) => (
                  <RequestCard key={r.id} request={r} />
                ))}
              </AnimatePresence>
            </ul>
          )}
        </Swap>
        {state === "ready" && (
          <LoadingMore
            more={waiting.hasNextPage}
            busy={waiting.isFetching}
            onMore={() => void waiting.fetchNextPage({ cancelRefetch: false })}
          />
        )}

        {rows.length > 0 && doneMeta && (
          <>
            <h2 className="border-border border-t px-4 pt-5 pb-2 text-[15px] font-semibold md:px-5">
              {t("decided")}
            </h2>
            <Swap id={`${type}-${phone ? "" : page}`}>
              {phone ? (
                <ul className="flex flex-col">
                  <AnimatePresence initial={false}>
                    {rows.map((r) => (
                      <DecidedRow key={r.id} request={r} />
                    ))}
                  </AnimatePresence>
                </ul>
              ) : (
                <DecidedTable rows={rows} type={type} />
              )}
            </Swap>
            <PanelPager
              page={doneMeta.page}
              limit={doneMeta.limit}
              total={doneMeta.total}
              onPage={(next) => {
                void setParams({ page: next === 1 ? null : next });
                scrollToTop(panel.current);
              }}
            />
            {phone && (
              <LoadingMore
                more={decided.hasNextPage}
                busy={decided.isFetching}
                onMore={() =>
                  void decided.fetchNextPage({ cancelRefetch: false })
                }
              />
            )}
          </>
        )}
        {decided.isPending && state === "ready" && <RowsSkeleton />}
      </Panel>
    </PanelPage>
  );
}

function Person({ request: r, sub }: { request: AdminRequest; sub: string }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Initials
        name={r.user.name}
        src={r.user.avatarUrl}
        className="size-10 shrink-0 text-[13px]"
      />
      <span className="flex min-w-0 flex-col gap-0.5">
        <b className="truncate text-sm font-semibold">{r.user.name}</b>
        <small className="text-muted-foreground truncate text-[13px]">
          <bdi>{sub}</bdi>
        </small>
      </span>
    </span>
  );
}

/** A waiting request: who asks, what for, and Reject + Approve. */
function RequestCard({ request: r }: { request: AdminRequest }) {
  const t = useT("admin.requests");
  const locale = useLocale() as Locale;
  const action = useRequestAction(r.id);
  const [confirmDialog, confirm] = useConfirm();
  const [rejecting, setRejecting] = useState(false);
  const store = r.store;
  const closing = r.closing;
  const busy = !!closing?.openShipments;
  const region = new Intl.DisplayNames([locale], { type: "region" });

  const approve = () =>
    confirm({
      title: t(`confirm.${r.type}Title`),
      text: t(`confirm.${r.type}Text`, {
        name: r.user.name,
        store: store?.storeName ?? closing?.name ?? "",
      }),
      ok: t(r.type === "close_store" ? "closeStore" : "approve"),
      destructive: r.type === "close_store",
      run: () => action.mutateAsync({ kind: "approve" }),
      done: t(`approved.${r.type}`, {
        name: r.user.name,
        store: store?.storeName ?? closing?.name ?? "",
      }),
    });
  const approveButton = (
    <Button
      size="sm"
      aria-disabled={busy || undefined}
      onClick={() => !busy && approve()}
    >
      {t("approve")}
    </Button>
  );

  return (
    <MovingRow as="li" className="border-border border-t first:border-t-0">
      <div className="flex flex-col gap-4 p-4 md:px-5 md:py-[18px]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 [&>:first-child]:flex-1 max-md:[&>:first-child]:basis-full">
          <Person
            request={r}
            sub={t("asked", {
              email: r.user.email,
              at: formatDayTime(r.createdAt, locale),
            })}
          />
          {/* Under the name on phones, as the board shows. */}
          <AutoTimer
            at={r.autoAt}
            variant="pill"
            className="max-md:ms-[52px]"
          />
        </div>
        {store && (
          <>
            <StoreBlock
              name={store.storeName}
              logo={null}
              link={storeLink(store.storeSlug)}
              text={store.description}
            />
            <dl className="grid grid-cols-3 gap-3 max-md:grid-cols-1">
              <Fact label={t("business")}>
                {t(`businessTypes.${store.businessType}`)}
              </Fact>
              <Fact label={t("phone")}>
                <bdi dir="ltr">{store.contact.phone}</bdi>
              </Fact>
              <Fact label={t("location")}>
                {store.address.city}
                {t("comma")}
                {region.of(store.address.country) ?? store.address.country}
              </Fact>
            </dl>
          </>
        )}
        {r.type === "admin" && (
          <Fine icon={SecurityCheckIcon}>{t("adminNote")}</Fine>
        )}
        {closing && (
          <>
            <StoreBlock
              name={closing.name}
              logo={closing.logo}
              link={closing.slug ? storeLink(closing.slug) : null}
            />
            <Fine icon={InformationCircleIcon}>
              {busy
                ? t("openShipments", { count: closing.openShipments })
                : t("closeNote")}
            </Fine>
          </>
        )}
        <div className="flex justify-end gap-2 max-md:[&>*]:flex-1">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setRejecting(true)}
            className="text-link"
          >
            {t("reject")}
          </Button>
          {busy ? (
            <Tooltip>
              <TooltipTrigger render={approveButton} />
              <TooltipContent>{t("busyTip")}</TooltipContent>
            </Tooltip>
          ) : (
            approveButton
          )}
        </div>
        {confirmDialog}
        <ReasonDialog
          open={rejecting}
          onClose={() => setRejecting(false)}
          title={t("rejectTitle")}
          presets={[t(`presets.${r.type}.a`), t(`presets.${r.type}.b`)]}
          run={(reason) => action.mutateAsync({ kind: "reject", reason })}
          done={t("rejected")}
          undo={() => action.mutateAsync({ kind: "reopen" })}
        />
      </div>
    </MovingRow>
  );
}

function StoreBlock({
  name,
  logo,
  link,
  text,
}: {
  name: string;
  logo: string | null;
  link: string | null;
  text?: string;
}) {
  return (
    <div className="bg-muted flex items-start gap-3 rounded-xl p-3.5">
      <StoreLogo store={{ name, logo, isPlatform: false }} size={48} />
      <span className="flex min-w-0 flex-col gap-0.5">
        <b className="truncate text-sm font-semibold">{name}</b>
        {link && (
          <small className="text-muted-foreground truncate text-[13px]">
            <bdi dir="ltr">{link}</bdi>
          </small>
        )}
        {text && (
          <p dir="auto" className="mt-1 text-sm leading-normal">
            {text}
          </p>
        )}
      </span>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="truncate text-sm">{children}</dd>
    </div>
  );
}

function Fine({
  icon,
  children,
}: {
  icon: typeof InformationCircleIcon;
  children: ReactNode;
}) {
  return (
    <p className="text-muted-foreground flex items-start gap-2 text-[13px] leading-normal">
      <Icon icon={icon} size={15} className="text-faint mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

function useDecision() {
  const t = useT("admin.requests");
  const locale = useLocale() as Locale;
  return {
    badge: (r: AdminRequest) => (
      <StatusBadge tone={r.status === "approved" ? "ok" : "danger"}>
        {t(`status.${r.status}`)}
      </StatusBadge>
    ),
    when: (r: AdminRequest) =>
      r.decided ? formatDayTime(r.decided.at, locale) : "",
    by: (r: AdminRequest) => t("by", { name: r.decided?.by ?? t("auto") }),
    what: (r: AdminRequest) =>
      r.store?.storeName ??
      r.closing?.name ??
      formatDayTime(r.createdAt, locale),
  };
}

function DecidedTable({
  rows,
  type,
}: {
  rows: AdminRequest[];
  type: RequestType;
}) {
  const t = useT("admin.requests");
  const ta = useT("admin");
  const tu = useT("admin.users");
  const d = useDecision();
  return (
    <table className="w-full table-fixed border-collapse">
      <thead>
        <tr>
          <th scope="col" className={cn(TH, "ps-5")}>
            {t("cols.person")}
          </th>
          <th scope="col" className={cn(TH, "w-[200px]")}>
            {t(type === "admin" ? "cols.asked" : "cols.store")}
          </th>
          <th scope="col" className={cn(TH, "w-[300px]")}>
            {t("cols.decision")}
          </th>
          <th scope="col" className={cn(TH, "w-[170px]")}>
            {t("cols.decided")}
          </th>
          <th scope="col" className={cn(TH, "w-[64px] pe-5")}>
            <span className="sr-only">{ta("openCol")}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <AnimatePresence initial={false}>
          {rows.map((r) => (
            <Row
              key={r.id}
              href={userHref(r.user.id)}
              label={tu("open", { name: r.user.name })}
            >
              <td className={cn(TD, "ps-5")}>
                <Person request={r} sub={r.user.email} />
              </td>
              <td className={cn(TD, "truncate text-sm")}>{d.what(r)}</td>
              <td className={TD}>
                <span className="flex min-w-0 flex-col items-start gap-1">
                  {d.badge(r)}
                  {r.reason && (
                    <small className="text-muted-foreground block max-w-full truncate text-[13px]">
                      {r.reason}
                    </small>
                  )}
                </span>
              </td>
              <td className={TD}>
                <span className="block truncate text-sm">{d.when(r)}</span>
                <small className="text-muted-foreground block truncate text-[13px]">
                  {d.by(r)}
                </small>
              </td>
            </Row>
          ))}
        </AnimatePresence>
      </tbody>
    </table>
  );
}

function DecidedRow({ request: r }: { request: AdminRequest }) {
  const d = useDecision();
  return (
    <MovingRow as="li" className="border-border border-t">
      <Link
        href={userHref(r.user.id)}
        className="focus-visible:ring-ring relative flex items-center gap-3 py-3 ps-4 pe-3 outline-none focus-visible:ring-2 focus-visible:ring-inset"
      >
        <Ripple />
        <Initials
          name={r.user.name}
          src={r.user.avatarUrl}
          className="size-10 shrink-0 text-[13px]"
        />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-center justify-between gap-3">
            <b className="truncate text-sm font-semibold">{r.user.name}</b>
            {d.badge(r)}
          </span>
          <small className="text-muted-foreground truncate text-[13px]">
            {d.what(r)} · {d.by(r)}
          </small>
          {r.reason && (
            <small className="text-muted-foreground truncate text-xs">
              {r.reason}
            </small>
          )}
        </span>
        <Icon
          icon={ArrowRight01Icon}
          size={18}
          flip
          className="text-faint shrink-0"
        />
      </Link>
    </MovingRow>
  );
}

function CardsSkeleton() {
  return (
    <ul aria-hidden className="flex flex-col">
      {[0, 1].map((i) => (
        <li
          key={i}
          className="border-border flex flex-col gap-4 border-t p-4 first:border-t-0 md:px-5 md:py-[18px]"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3.5 w-52" />
            </div>
          </div>
          <Skeleton className="h-[84px] rounded-xl" />
          <div className="flex justify-end gap-2">
            <Skeleton className="h-9 w-20 rounded-lg" />
            <Skeleton className="h-9 w-24 rounded-lg" />
          </div>
        </li>
      ))}
    </ul>
  );
}
