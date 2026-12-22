"use client";

import { Switch } from "@base-ui/react/switch";
import {
  InformationCircleIcon,
  Notification01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence, motion } from "motion/react";
import { parseAsInteger, parseAsStringLiteral, useQueryStates } from "nuqs";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { SwitchTrack } from "~/components/filter-controls";
import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import { useMediaQuery } from "~/hooks/use-media-query";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { useTimeAgo } from "~/i18n/use-time-ago";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import { useMe } from "~/modules/auth/queries";
import {
  CategoryTile,
  NotificationTile,
} from "~/modules/notifications/components/notification-tile";
import {
  useMarkAllRead,
  useMarkRead,
  useNotificationPage,
  useNotificationSettings,
  useSaveNotificationSetting,
  useUnreadCount,
} from "~/modules/notifications/queries";
import type {
  Notification,
  NotificationCategory,
} from "~/modules/notifications/types";
import { useNotificationText } from "~/modules/notifications/use-notification-text";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "~/ui/tabs";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";

const TABS = ["all", "unread", "settings"] as const;
type Tab = (typeof TABS)[number];
/** Every person's, in the boards' order; Security joins them (owner,
 * 2026-12-19). Seller and admin ones only for who gets them. */
const BASE: NotificationCategory[] = [
  "orders",
  "payments",
  "requests",
  "qa",
  "reviews",
  "promotions",
  "security",
];
const CATEGORIES = [...BASE, "seller", "admin"] as const;
const params = {
  tab: parseAsStringLiteral(TABS).withDefault("all"),
  category: parseAsStringLiteral(CATEGORIES),
  page: parseAsInteger.withDefault(1),
};
/** The panel's own breakpoint: its sidebar and pager start at `md`. */
const PANEL_PHONE = "(max-width: 767.98px)";
const EASE = [0.2, 0.8, 0.2, 1] as const;

function useCategories(): NotificationCategory[] {
  const me = useMe().data;
  return [
    ...BASE,
    ...(me?.storeId ? (["seller"] as const) : []),
    ...(me?.role === "admin" ? (["admin"] as const) : []),
  ];
}

/**
 * Account → Notifications (PRD §12.6, §4.19, boards `AccountNotifications`,
 * `AccountNotificationSettings`, their `Mobile…` and `…Empty`): All / Unread
 * / Settings, a category filter, Mark all as read and the category toggles.
 * New ones arrive live: `notification.created` refetches the list.
 */
export function NotificationsView() {
  const t = useT("account.notifications");
  const tn = useT("notifications");
  const ts = useT("shell");
  const [{ tab, category, page }, setParams] = useQueryStates(params);
  const unread = useUnreadCount().data ?? 0;
  const markAll = useMarkAllRead();
  const panel = useRef<HTMLElement>(null);
  const canMarkAll = unread > 0 && tab !== "settings";
  const markAllRead = () =>
    markAll.mutate(undefined, {
      onSuccess: () => toast.success(t("markedAll")),
    });

  return (
    <PanelPage
      title={ts("notifications")}
      action={
        canMarkAll && (
          <Button
            variant="icon"
            aria-label={tn("markAll")}
            disabled={markAll.isPending}
            onClick={markAllRead}
          >
            <Icon icon={Tick02Icon} />
          </Button>
        )
      }
      heading={
        <div className="flex min-h-11 items-center justify-between gap-4 max-md:hidden">
          <h1 className="text-[26px] font-bold">{ts("notifications")}</h1>
          {canMarkAll && (
            <Button
              variant="secondary"
              icon={<Icon icon={Tick02Icon} size={18} />}
              loading={markAll.isPending}
              onClick={markAllRead}
            >
              {tn("markAll")}
            </Button>
          )}
        </div>
      }
    >
      <section
        ref={panel}
        aria-label={ts("notifications")}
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
              <TabButton
                key={value}
                value={value}
                count={value === "unread" ? unread : undefined}
              />
            ))}
          </TabsList>
        </Tabs>
        <Swap id={tab === "settings" ? "settings" : "list"}>
          {tab === "settings" ? (
            <Settings />
          ) : (
            <List
              unread={tab === "unread"}
              category={category}
              page={page}
              onCategory={(next) =>
                void setParams({ category: next, page: null })
              }
              onPage={(next) => {
                void setParams({ page: next === 1 ? null : next });
                scrollToTop(panel.current);
              }}
            />
          )}
        </Swap>
      </section>
    </PanelPage>
  );
}

function TabButton({ value, count }: { value: Tab; count?: number }) {
  const t = useT("account.notifications.tabs");
  const hydrated = useHydrated();
  return (
    <TabsTrigger
      value={value}
      disabled={!hydrated}
      className="group text-muted-foreground hover:text-foreground data-active:text-foreground after:bg-brand focus-visible:ring-ring relative flex h-12 min-w-0 flex-1 items-center justify-center gap-[5px] rounded-sm px-1 text-[13px] font-medium whitespace-nowrap transition-colors duration-200 outline-none after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:scale-x-0 after:rounded-full after:transition-transform after:duration-300 focus-visible:ring-2 data-active:after:scale-x-100 motion-reduce:after:transition-none md:h-[52px] md:flex-none md:gap-2 md:px-3 md:text-sm md:after:inset-x-3"
    >
      <span className="truncate">{t(value)}</span>
      {count !== undefined && (
        // With none it folds away, gap included, so the tabs stay evenly spaced.
        <span
          className={cn(
            "grid transition-[grid-template-columns,margin] duration-200 motion-reduce:transition-none",
            count > 0
              ? "grid-cols-[1fr]"
              : "-ms-[5px] grid-cols-[0fr] md:-ms-2",
          )}
        >
          <span className="min-w-0 overflow-hidden">
            <AnimatedNumber
              value={count}
              className="pill-center bg-muted text-badge-text group-data-active:bg-primary group-data-active:text-primary-foreground h-[18px] min-w-[18px] rounded-full px-[5px] text-[11px] font-bold transition-colors duration-200 md:h-5 md:min-w-5 md:px-1.5"
            />
          </span>
        </span>
      )}
    </TabsTrigger>
  );
}

function List({
  unread,
  category,
  page,
  onCategory,
  onPage,
}: {
  unread: boolean;
  category: NotificationCategory | null;
  page: number;
  onCategory: (category: NotificationCategory | null) => void;
  onPage: (page: number) => void;
}) {
  const t = useT("account.notifications");
  const tn = useT("notifications");
  const tr = useT("account.orders");
  const categories = useCategories();
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useNotificationPage(
    unread,
    category,
    phone ? null : page,
    phone !== null,
  );
  const { data, isPending, isError, isFetching } = query;
  const items = data?.pages.flatMap((p) => p.data) ?? [];
  const meta = data?.pages[0]?.meta;
  const state = isError
    ? "error"
    : isPending
      ? "loading"
      : items.length
        ? "ready"
        : "empty";

  return (
    <>
      {/* Phones: the same chips in one row that scrolls sideways. */}
      <div
        role="group"
        aria-label={t("category")}
        className="max-md:snap-row md:border-border flex gap-2 px-4 pt-3 pb-1 md:flex-wrap md:border-b md:px-5 md:py-3.5"
      >
        {[null, ...categories].map((value) => (
          <Chip
            key={value ?? "all"}
            on={category === value}
            onClick={() => onCategory(value)}
          >
            {value ? t(`categories.${value}`) : t("all")}
          </Chip>
        ))}
      </div>

      <Swap id={`${unread}-${category}-${phone ? "" : page}-${state}`}>
        {state === "loading" && <ListSkeleton />}
        {state === "error" && (
          <EmptyState
            icon={Notification01Icon}
            title={tn("loadFailed")}
            action={
              <Button variant="secondary" onClick={() => void query.refetch()}>
                {tr("retry")}
              </Button>
            }
          />
        )}
        {state === "empty" && (
          <EmptyState
            icon={Notification01Icon}
            title={t(unread ? "caughtUp" : "empty")}
            description={t("emptyText")}
          />
        )}
        {state === "ready" && (
          <ul className="flex flex-col">
            {/* New ones slide in at the top while the page is open. */}
            <AnimatePresence initial={false}>
              {items.map((item) => (
                <motion.li
                  key={item.id}
                  initial={{ height: 0 }}
                  animate={{ height: "auto" }}
                  exit={{ height: 0 }}
                  transition={{ duration: 0.3, ease: EASE }}
                  className="border-border overflow-hidden border-t first:border-t-0"
                >
                  <Row item={item} />
                </motion.li>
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
            onPage={onPage}
          />
          {phone && (
            <LoadingMore
              more={query.hasNextPage}
              busy={isFetching}
              onMore={() => void query.fetchNextPage({ cancelRefetch: false })}
            />
          )}
        </>
      )}
    </>
  );
}

function Chip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  const hydrated = useHydrated();
  const self = useRef<HTMLButtonElement>(null);
  // The chosen chip slides to the middle of the phone row, also on arrival.
  useEffect(() => {
    if (!on || !self.current) return;
    const row = self.current.parentElement!;
    if (row.scrollWidth <= row.clientWidth) return;
    self.current.scrollIntoView({
      inline: "center",
      block: "nearest",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, [on]);
  return (
    <button
      ref={self}
      type="button"
      aria-pressed={on}
      disabled={!hydrated}
      onClick={onClick}
      className="pill-center border-border bg-background hover:border-faint disabled:text-faint aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground focus-visible:ring-ring relative h-9 shrink-0 overflow-hidden rounded-full border px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
    >
      <Ripple />
      {children}
    </button>
  );
}

/** Opening one reads it and goes where it points. */
function Row({ item }: { item: Notification }) {
  const { title, body } = useNotificationText()(item);
  const timeAgo = useTimeAgo();
  const read = useMarkRead();
  const unread = !item.readAt;
  return (
    <Link
      href={item.link}
      onClick={() => unread && read.mutate(item.id)}
      className={cn(
        "focus-visible:ring-ring relative grid grid-cols-[40px_minmax(0,1fr)_auto] items-start gap-3 px-4 py-3.5 transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset md:gap-3.5 md:px-5 md:py-4",
        unread
          ? "bg-brand-soft/30 hover:bg-brand-soft/60"
          : "hover:bg-muted/60",
      )}
    >
      <Ripple />
      <NotificationTile item={item} />
      <span className="flex min-w-0 flex-col gap-1">
        <span
          className={cn(
            "text-sm leading-5",
            unread ? "font-bold" : "font-medium",
          )}
        >
          {title}
        </span>
        {body && (
          <span className="text-muted-foreground text-[13px] leading-[1.45] md:text-sm">
            {body}
          </span>
        )}
      </span>
      <span className="text-faint pt-0.5 text-xs whitespace-nowrap">
        {timeAgo(item.createdAt)}
      </span>
    </Link>
  );
}

/** The category toggles: off ⇒ the server stops creating them. */
function Settings() {
  const t = useT("account.notifications");
  const tr = useT("account.orders");
  const categories = useCategories();
  const query = useNotificationSettings();
  const save = useSaveNotificationSetting();
  const settings = query.data;
  const state = settings ? "ready" : query.isError ? "error" : "loading";
  return (
    <>
      <p className="text-muted-foreground flex gap-2 px-4 pt-4 text-[13px] leading-[1.45] md:px-5">
        <Icon
          icon={InformationCircleIcon}
          size={16}
          className="mt-px shrink-0"
        />
        {t("settingsNote")}
      </p>
      <Swap id={state}>
        {state === "loading" && <SettingsSkeleton count={categories.length} />}
        {state === "error" && (
          <EmptyState
            icon={Notification01Icon}
            title={t("settingsFailed")}
            action={
              <Button variant="secondary" onClick={() => void query.refetch()}>
                {tr("retry")}
              </Button>
            }
          />
        )}
        {settings && (
          <ul className="mt-2 flex flex-col">
            {categories.map((category) => (
              <li
                key={category}
                className="border-border border-t first:border-t-0"
              >
                <Switch.Root
                  checked={settings[category]}
                  onCheckedChange={(on) => save.mutate({ [category]: on })}
                  nativeButton
                  render={<button type="button" />}
                  className="group/row focus-visible:ring-ring relative flex w-full items-center gap-3 px-4 py-3.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-inset md:gap-4 md:px-5 md:py-4"
                >
                  <Ripple />
                  <CategoryTile category={category} />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-sm leading-5 font-medium">
                      {t(`categories.${category}`)}
                    </span>
                    <span className="text-muted-foreground text-[13px] leading-[1.45] md:text-sm">
                      {t(`descriptions.${category}`)}
                    </span>
                  </span>
                  <SwitchTrack className="group-data-checked/row:bg-primary" />
                </Switch.Root>
              </li>
            ))}
          </ul>
        )}
      </Swap>
    </>
  );
}

/** Title and line widths, like real ones of different lengths. */
const LINES = [
  ["w-48", "w-72"],
  ["w-40", "w-60"],
  ["w-52", "w-80"],
  ["w-36", "w-56"],
] as const;

function ListSkeleton() {
  return (
    <div aria-hidden className="flex flex-col">
      {LINES.map(([title, line], i) => (
        <div
          key={i}
          className="border-border grid grid-cols-[40px_minmax(0,1fr)_auto] gap-3 border-t px-4 py-3.5 first:border-t-0 md:gap-3.5 md:px-5 md:py-4"
        >
          <Skeleton className="size-10 rounded-xl" />
          <div className="flex flex-col gap-2 pt-0.5">
            <Skeleton className={cn("h-4 max-w-[75%] rounded-full", title)} />
            <Skeleton className={cn("h-3.5 max-w-full rounded-full", line)} />
          </div>
          <Skeleton className="mt-1 h-3 w-12 rounded-full" />
        </div>
      ))}
    </div>
  );
}

function SettingsSkeleton({ count }: { count: number }) {
  return (
    <div aria-hidden className="mt-2 flex flex-col">
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          className="border-border flex items-center gap-3 border-t px-4 py-3.5 first:border-t-0 md:gap-4 md:px-5 md:py-4"
        >
          <Skeleton className="size-10 rounded-xl" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton
              className={cn("h-4 rounded-full", i % 2 ? "w-24" : "w-32")}
            />
            <Skeleton
              className={cn(
                "h-3.5 max-w-full rounded-full",
                LINES[i % LINES.length]![1],
              )}
            />
          </div>
          <Skeleton className="h-[22px] w-[38px] rounded-full" />
        </div>
      ))}
    </div>
  );
}
