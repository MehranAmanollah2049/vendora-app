"use client";

import { AnimatePresence } from "motion/react";
import { UserMultipleIcon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
} from "nuqs";
import { useRef } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { ResponsiveSelect } from "~/components/responsive-select";
import { StatusBadge } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { ADMIN_NAV } from "~/config/nav";
import { useMediaQuery } from "~/hooks/use-media-query";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatMonthYear } from "~/lib/dates";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import { useAdminUsers } from "~/modules/admin/queries";
import {
  USER_ROLES,
  type AdminUserRow,
  type UserRole,
} from "~/modules/admin/types";
import { Initials } from "~/modules/auth/components/initials";
import { Search } from "~/views/account/orders-view";
import { RowsSkeleton } from "~/views/seller/shipments-view";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import {
  AdminHeading,
  LoadError,
  Panel,
  Person,
  PhoneRow,
  Row,
  Table,
  TD,
  listState,
} from "./admin-parts";

const params = {
  q: parseAsString.withDefault(""),
  role: parseAsStringLiteral(USER_ROLES),
  page: parseAsInteger.withDefault(1),
};
const PANEL_PHONE = "(max-width: 767.98px)";
export const userHref = (id: string) => `${ADMIN_NAV.users.href}/${id}`;

export function RoleBadge({ role }: { role: UserRole }) {
  const t = useT("admin.users.roles");
  return (
    <StatusBadge tone={role === "user" ? "off" : "progress"}>
      {t(role)}
    </StatusBadge>
  );
}

export function AccessBadge({ status }: { status: AdminUserRow["status"] }) {
  const t = useT("admin.users");
  return (
    <StatusBadge tone={status === "active" ? "ok" : "off"}>
      {t(status)}
    </StatusBadge>
  );
}

/**
 * Users (10J, PRD §12.8, boards `AdminUsers`, `MobileAdminUsers`): everyone
 * with an account, searchable by name or email and filtered by role; each
 * row opens the user.
 */
export function AdminUsersView() {
  const t = useT("admin.users");
  const [{ q, role, page }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useAdminUsers(
    q,
    role ?? "",
    phone ? null : page,
    phone !== null,
  );
  const rows = query.data?.pages.flatMap((p) => p.data) ?? [];
  const meta = query.data?.pages[0]?.meta;
  const panel = useRef<HTMLElement>(null);
  const state = listState({ ...query, count: rows.length });
  const filtered = !!q || !!role;

  const roleSelect = (
    <ResponsiveSelect
      size="sm"
      sheet
      label={t("role")}
      value={role ?? ""}
      onValueChange={(next) =>
        void setParams({ role: (next as UserRole) || null, page: null })
      }
      options={[
        { value: "", label: t("allRoles") },
        ...USER_ROLES.map((value) => ({
          value,
          label: t(`rolesPlural.${value}`),
        })),
      ]}
      className="shrink-0 max-md:h-11 max-md:w-full md:w-[160px]"
    />
  );
  const search = (
    <Search
      q={q}
      busy={!!q && query.isFetching}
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
        <div className="md:border-border flex gap-2 max-md:mx-4 max-md:my-3 md:justify-end md:border-b md:px-5 md:py-3">
          {search}
          <div className="w-[136px] shrink-0 md:w-auto">{roleSelect}</div>
        </div>
        <Swap id={`${q}-${role}-${phone ? "" : page}-${state}`}>
          {state === "loading" && <RowsSkeleton />}
          {state === "error" && (
            <LoadError
              icon={UserMultipleIcon}
              onRetry={() => void query.refetch()}
            />
          )}
          {state === "empty" && (
            <EmptyState
              icon={UserMultipleIcon}
              title={filtered ? t("noMatch") : t("empty")}
              description={filtered ? t("noMatchText") : t("emptyText")}
            />
          )}
          {state === "ready" && <UserRows rows={rows} phone={!!phone} />}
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
                busy={query.isFetching}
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

function UserRows({ rows, phone }: { rows: AdminUserRow[]; phone: boolean }) {
  const t = useT("admin.users");
  const locale = useLocale() as Locale;
  const name = (u: AdminUserRow) =>
    u.me ? t("you", { name: u.name }) : u.name;
  if (phone) {
    return (
      <ul className="flex flex-col">
        <AnimatePresence initial={false}>
          {rows.map((u) => (
            <PhoneRow
              key={u.id}
              href={userHref(u.id)}
              lead={
                <Initials
                  name={u.name}
                  src={u.avatarUrl}
                  className="size-9 shrink-0 text-xs"
                />
              }
              title={<bdi>{name(u)}</bdi>}
              sub={u.email}
              end={
                <AnimatedNumber
                  value={u.wallet}
                  money
                  className="font-price shrink-0 text-sm font-bold"
                />
              }
              badge={<RoleBadge role={u.role} />}
            />
          ))}
        </AnimatePresence>
      </ul>
    );
  }
  return (
    <Table
      cols={[
        [t("cols.user")],
        [t("cols.role"), "w-[190px]"],
        [t("cols.joined"), "w-[150px]"],
        [t("cols.status"), "w-[140px]"],
        [t("cols.orders"), "w-[90px]"],
        [t("cols.wallet"), "w-[120px]"],
      ]}
    >
      {rows.map((u) => (
        <Row
          key={u.id}
          href={userHref(u.id)}
          label={t("open", { name: u.name })}
        >
          <td className={cn(TD, "ps-5")}>
            <Person
              name={u.name}
              label={name(u)}
              src={u.avatarUrl}
              sub={u.email}
            />
          </td>
          <td className={TD}>
            <span className="flex min-w-0 flex-col items-start gap-1">
              <RoleBadge role={u.role} />
              {u.store && (
                <small className="text-muted-foreground max-w-full truncate text-[13px]">
                  {u.store.name}
                </small>
              )}
            </span>
          </td>
          <td className={cn(TD, "text-sm whitespace-nowrap")}>
            {formatMonthYear(u.createdAt, locale)}
          </td>
          <td className={TD}>
            <AccessBadge status={u.status} />
          </td>
          <td className={cn(TD, "text-end text-sm")}>
            <AnimatedNumber value={u.orders} />
          </td>
          <td className={cn(TD, "text-end")}>
            <AnimatedNumber
              value={u.wallet}
              money
              className="font-price text-sm font-bold"
            />
          </td>
        </Row>
      ))}
    </Table>
  );
}
