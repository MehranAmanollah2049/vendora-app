"use client";

import { Switch } from "@base-ui/react/switch";
import {
  ArrowRight01Icon,
  InformationCircleIcon,
  UserMultipleIcon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { parseAsInteger, useQueryState } from "nuqs";
import { useRef } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { SwitchTrack } from "~/components/filter-controls";
import { LoadingText } from "~/components/loading-text";
import { Swap } from "~/components/swap";
import { ADMIN_NAV } from "~/config/nav";
import { useMediaQuery } from "~/hooks/use-media-query";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { api } from "~/lib/api-client";
import { formatDayMonth, formatMonthYear } from "~/lib/dates";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import {
  useAdminUser,
  useUserAction,
  useUserOrders,
} from "~/modules/admin/queries";
import type { AdminUser } from "~/modules/admin/types";
import { Initials } from "~/modules/auth/components/initials";
import { StoreLogo } from "~/modules/stores/components/store-logo";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import { BackLink } from "./admin-parts";
import { PaymentBadge } from "./order-badges";
import { HEAD, PANEL } from "./order-view";
import { useConfirm } from "./product-parts";
import { AccessBadge, RoleBadge } from "./users-view";

const PANEL_PHONE = "(max-width: 767.98px)";

/**
 * One user (10J, PRD §12.8, boards `AdminUser`, `MobileAdminUser`): their
 * orders, wallet and store, and the two things an admin changes: the admin
 * role and whether they can sign in. Never on your own account.
 */
export function AdminUserView({ id }: { id: string }) {
  const t = useT("admin.users");
  const locale = useLocale() as Locale;
  const query = useAdminUser(id);
  const { data: u, isPending, isError } = query;
  const state = isPending ? "loading" : isError ? "error" : "ready";
  const line =
    u &&
    `${u.email} · ${t("joined", { date: formatMonthYear(u.createdAt, locale) })}`;

  return (
    <PanelPage
      title={u?.name ?? t("one")}
      back={ADMIN_NAV.users.href}
      heading={
        <div className="max-md:hidden">
          <BackLink href={ADMIN_NAV.users.href}>{t("all")}</BackLink>
        </div>
      }
    >
      <Swap id={state}>
        {state === "loading" && <UserSkeleton />}
        {state === "error" && (
          <EmptyState
            icon={UserMultipleIcon}
            title={t("loadFailedOne")}
            action={
              <Button variant="secondary" onClick={() => void query.refetch()}>
                {t("retry")}
              </Button>
            }
          />
        )}
        {state === "ready" && u && (
          <div className="flex flex-col md:mt-2 md:grid md:grid-cols-[minmax(0,1fr)_320px] md:items-start md:gap-5">
            <div className="flex min-w-0 flex-col md:gap-5">
              <section
                aria-label={u.name}
                className={cn(
                  PANEL,
                  "flex items-center gap-3.5 p-4 max-md:border-t-0 md:p-5",
                )}
              >
                <Initials
                  name={u.name}
                  src={u.avatarUrl}
                  className="size-14 text-base"
                />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <h1 className="font-display truncate text-lg font-bold md:text-[22px]">
                    {u.me ? t("you", { name: u.name }) : u.name}
                  </h1>
                  <small className="text-muted-foreground truncate text-[13px]">
                    <LoadingText text={line} className="w-56" />
                  </small>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1.5 md:flex-row md:items-center md:gap-2">
                  <RoleBadge role={u.role} />
                  <AccessBadge status={u.status} />
                </span>
              </section>
              <Orders user={u} />
              {u.store && <StorePanel store={u.store} />}
            </div>
            <aside className="md:below-header-6 flex flex-col md:sticky md:gap-4">
              <section aria-label={t("wallet")} className={PANEL}>
                <h2 className={HEAD}>{t("wallet")}</h2>
                <div className="px-4 pb-4 md:p-5">
                  <AnimatedNumber
                    value={u.wallet}
                    money
                    className="font-price text-[22px] font-extrabold"
                  />
                </div>
              </section>
              <Access user={u} />
            </aside>
          </div>
        )}
      </Swap>
    </PanelPage>
  );
}

function Orders({ user }: { user: AdminUser }) {
  const t = useT("admin.users");
  const locale = useLocale() as Locale;
  const [page, setPage] = useQueryState("page", parseAsInteger.withDefault(1));
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useUserOrders(user.id, phone ? null : page, phone !== null);
  const rows = query.data?.pages.flatMap((p) => p.data) ?? [];
  const meta = query.data?.pages[0]?.meta;
  const panel = useRef<HTMLElement>(null);
  const state = query.isError
    ? "error"
    : query.isPending
      ? "loading"
      : rows.length
        ? "ready"
        : "empty";
  return (
    <section ref={panel} aria-label={t("orders")} className={PANEL}>
      <h2 className={cn(HEAD, "justify-between")}>
        {t("orders")}
        <span className="text-muted-foreground text-[13px] font-medium">
          {t("orderCount", { count: user.orders })}
        </span>
      </h2>
      <Swap id={`${phone ? "" : page}-${state}`}>
        {state === "loading" && (
          <div aria-hidden className="flex flex-col">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="border-border flex items-center gap-3 px-4 py-3.5 not-first:border-t md:px-5"
              >
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3.5 w-16" />
                </div>
                <Skeleton className="h-6 w-16 rounded-full" />
                <Skeleton className="h-4 w-14" />
              </div>
            ))}
          </div>
        )}
        {state === "error" && (
          <EmptyState
            size="sm"
            icon={UserMultipleIcon}
            title={t("ordersFailed")}
            action={
              <Button variant="secondary" onClick={() => void query.refetch()}>
                {t("retry")}
              </Button>
            }
          />
        )}
        {state === "empty" && (
          <p className="text-muted-foreground px-4 pb-4 text-sm md:p-5">
            {t("noOrders")}
          </p>
        )}
        {state === "ready" && (
          <ul className="flex flex-col">
            {rows.map((o) => (
              <li key={o.id} className="border-border not-first:border-t">
                <Link
                  href={`${ADMIN_NAV.orders.href}/${o.id}`}
                  className="hover:bg-muted/60 focus-visible:ring-ring relative flex items-center gap-3 px-4 py-3 transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset md:px-5"
                >
                  <Ripple />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <b className="text-sm font-semibold">{o.number}</b>
                    <small className="text-muted-foreground text-[13px]">
                      {formatDayMonth(o.createdAt, locale)}
                    </small>
                  </span>
                  <PaymentBadge status={o.status} />
                  <AnimatedNumber
                    value={o.total}
                    money
                    className="font-price w-20 text-end text-sm font-bold"
                  />
                  <Icon
                    icon={ArrowRight01Icon}
                    size={18}
                    flip
                    className="text-faint shrink-0"
                  />
                </Link>
              </li>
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
            onPage={(next) => {
              void setPage(next === 1 ? null : next);
              scrollToTop(panel.current);
            }}
          />
          {phone && (
            <LoadingMore
              more={query.hasNextPage}
              busy={query.isFetching}
              onMore={() => void query.fetchNextPage({ cancelRefetch: false })}
            />
          )}
        </>
      )}
    </section>
  );
}

function StorePanel({ store }: { store: NonNullable<AdminUser["store"]> }) {
  const t = useT("admin.users");
  return (
    <section aria-label={t("store")} className={PANEL}>
      <h2 className={HEAD}>{t("store")}</h2>
      <Link
        href={`${ADMIN_NAV.stores.href}/${store.id}`}
        className="hover:bg-muted/60 focus-visible:ring-ring relative flex items-center gap-3 px-4 pb-4 transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset md:p-5"
      >
        <Ripple />
        <StoreLogo store={{ ...store, isPlatform: false }} size={40} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className="truncate text-sm font-semibold">{store.name}</b>
          <small className="text-muted-foreground truncate text-[13px]">
            {t("storeLine", { city: store.city, count: store.salesCount })}
          </small>
        </span>
        <Icon
          icon={ArrowRight01Icon}
          size={18}
          flip
          className="text-faint shrink-0"
        />
      </Link>
    </section>
  );
}

/** The admin role and sign-in access, each behind a confirm with Undo. */
function Access({ user: u }: { user: AdminUser }) {
  const t = useT("admin.users");
  const action = useUserAction(u.id);
  const [dialog, confirm] = useConfirm();
  const isAdmin = u.role === "admin";
  const on = u.status === "active";
  const patch = (body: Parameters<typeof action.mutateAsync>[0]) => () =>
    action.mutateAsync(body);
  // Undo calls the API itself: the page may be gone.
  const undo = (body: object) => () =>
    api.patch<void>(`/admin/users/${u.id}`, body);
  const role = () =>
    confirm(
      isAdmin
        ? {
            title: t("confirm.removeTitle", { name: u.name }),
            text: t("confirm.removeText"),
            ok: t("removeAdmin"),
            destructive: true,
            run: patch({ role: "user" }),
            done: t("removedToast", { name: u.name }),
            undo: undo({ role: "admin" }),
          }
        : {
            title: t("confirm.makeTitle", { name: u.name }),
            text: t("confirm.makeText"),
            ok: t("makeAdmin"),
            run: patch({ role: "admin" }),
            done: t("madeToast", { name: u.name }),
            undo: undo({ role: "user" }),
          },
    );
  const access = () =>
    confirm(
      on
        ? {
            title: t("confirm.offTitle", { name: u.name }),
            text: t("confirm.offText"),
            ok: t("deactivate"),
            destructive: true,
            run: patch({ status: "deactivated" }),
            done: t("offToast", { name: u.name }),
            undo: undo({ status: "active" }),
          }
        : {
            title: t("confirm.onTitle", { name: u.name }),
            text: t("confirm.onText"),
            ok: t("activate"),
            run: patch({ status: "active" }),
            done: t("onToast", { name: u.name }),
            undo: undo({ status: "deactivated" }),
          },
    );
  const ROW = "flex min-h-[52px] items-center gap-3 px-4 md:px-5";
  return (
    <section aria-label={t("access")} className={PANEL}>
      <h2 className={HEAD}>{t("access")}</h2>
      <div className="flex flex-col pb-2 md:py-2">
        <div className={ROW}>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <b className="text-sm font-semibold">{t("admin")}</b>
            <small className="text-muted-foreground text-[13px]">
              {t("adminHint")}
            </small>
          </span>
          <Button
            variant="secondary"
            size="sm"
            aria-disabled={u.me}
            onClick={() => !u.me && role()}
          >
            {isAdmin ? t("remove") : t("makeAdmin")}
          </Button>
        </div>
        <Switch.Root
          checked={on}
          onCheckedChange={() => !u.me && access()}
          aria-disabled={u.me}
          nativeButton
          render={<button type="button" />}
          className={cn(
            ROW,
            "group/row focus-visible:ring-ring relative overflow-hidden text-start outline-none focus-visible:ring-2 focus-visible:ring-inset aria-disabled:cursor-not-allowed",
          )}
        >
          <Ripple />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <b className="text-sm font-semibold">{t("canSignIn")}</b>
            <small className="text-muted-foreground text-[13px]">
              {t(u.status)}
            </small>
          </span>
          <SwitchTrack className={u.me ? "opacity-50" : undefined} />
        </Switch.Root>
        {u.me && (
          <p className="text-muted-foreground flex items-start gap-2 px-4 pt-1 pb-2 text-[13px] leading-[1.45] md:px-5">
            <Icon
              icon={InformationCircleIcon}
              size={16}
              className="text-faint mt-px flex-none"
            />
            {t("ownGuard")}
          </p>
        )}
      </div>
      {dialog}
    </section>
  );
}

function UserSkeleton() {
  return (
    <div
      aria-hidden
      className="flex flex-col md:mt-2 md:grid md:grid-cols-[minmax(0,1fr)_320px] md:items-start md:gap-5"
    >
      <div className="flex flex-col md:gap-5">
        <div
          className={cn(
            PANEL,
            "flex items-center gap-3.5 p-4 max-md:border-t-0 md:p-5",
          )}
        >
          <Skeleton className="size-14 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-3.5 w-56" />
          </div>
          <Skeleton className="h-6 w-16 rounded-full" />
        </div>
        <div className={cn(PANEL, "flex flex-col gap-3 p-4 md:p-5")}>
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      </div>
      <div className="flex flex-col md:gap-4">
        {[0, 1].map((i) => (
          <div key={i} className={cn(PANEL, "flex flex-col gap-3 p-4 md:p-5")}>
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-6 w-32" />
          </div>
        ))}
      </div>
    </div>
  );
}
