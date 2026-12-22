"use client";

import {
  AlertCircleIcon,
  ArrowRight01Icon,
  BubbleChatQuestionIcon,
  DiscountTag01Icon,
  LockPasswordIcon,
  Notification01Icon,
  PackageIcon,
  SecurityCheckIcon,
  Settings01Icon,
  StarIcon,
  Store01Icon,
  UserCheck01Icon,
  UserShield01Icon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence, motion } from "motion/react";
import { useState, type ReactNode } from "react";

import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { useTimeAgo } from "~/i18n/use-time-ago";
import { cn } from "~/lib/utils";
import {
  useLatestNotifications,
  useMarkAllRead,
  useMarkRead,
  useUnreadCount,
} from "~/modules/notifications/queries";
import { signInMark } from "~/modules/notifications/sign-in-mark";
import type {
  Notification,
  NotificationCategory,
} from "~/modules/notifications/types";
import { useNotificationText } from "~/modules/notifications/use-notification-text";
import { Button, buttonVariants } from "~/ui/button";
import { Icon, type IconSvgElement } from "~/ui/icon";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "~/ui/popover";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { Spinner } from "~/ui/spinner";

const PAGE = "/account/notifications";

const TEXT_LINK =
  "text-link hover:text-link-hover focus-visible:ring-ring rounded-sm text-[13px] font-semibold transition-[color,opacity] duration-200 outline-none focus-visible:ring-2";

const INK = "bg-muted text-foreground";
const AMBER = "bg-place text-place-foreground";
const LOOKS: Record<
  NotificationCategory,
  { icon: IconSvgElement; tile: string }
> = {
  orders: { icon: PackageIcon, tile: INK },
  payments: { icon: Wallet01Icon, tile: "bg-like/10 text-like" },
  requests: { icon: UserCheck01Icon, tile: INK },
  qa: { icon: BubbleChatQuestionIcon, tile: AMBER },
  reviews: { icon: StarIcon, tile: AMBER },
  seller: { icon: Store01Icon, tile: INK },
  admin: { icon: UserShield01Icon, tile: INK },
  security: { icon: SecurityCheckIcon, tile: INK },
  promotions: { icon: DiscountTag01Icon, tile: INK },
};

/** The bell with its red dot: a popover on desktop, a bottom sheet on phones
 * (PRD §12.1, boards `HeaderNotifications` and `…Empty`). */
export function NotificationsMenu({
  as,
  className,
}: {
  as: "popover" | "sheet";
  className?: string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const hydrated = useHydrated();
  const unread = useUnreadCount().data ?? 0;
  // Loaded with the bell, not on the click: it opens straight into the list
  // or the empty state.
  useLatestNotifications();
  const close = () => setOpen(false);

  const title = t("shell.notifications");
  const bell = (
    <>
      <Icon icon={Notification01Icon} />
      <span
        aria-hidden
        className={cn(
          "bg-brand absolute top-[11px] size-[7px] rounded-full transition-[scale,opacity] duration-300",
          as === "popover" ? "ring-background end-3 ring-2" : "end-2",
          unread === 0 && "scale-0 opacity-0",
        )}
      />
    </>
  );
  const trigger = {
    variant: "icon",
    disabled: !hydrated,
    "aria-label":
      unread > 0 ? t("notifications.withUnread", { count: unread }) : title,
    className: cn("aria-expanded:before:bg-muted", className),
  } as const;
  const actions = <Actions unread={unread > 0} onLeave={close} />;

  if (as === "sheet") {
    return (
      <>
        <Button
          {...trigger}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          {bell}
        </Button>
        <ResponsiveDialog open={open} onOpenChange={setOpen}>
          <ResponsiveDialogContent>
            <ResponsiveDialogHeader title={title} actions={actions} />
            <Latest
              unread={unread > 0}
              onLeave={close}
              // A short phone may need to scroll; the bar itself never shows.
              className="min-h-0 flex-1 [scrollbar-width:none] overflow-y-auto overscroll-contain pt-2"
            />
          </ResponsiveDialogContent>
        </ResponsiveDialog>
      </>
    );
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger disabled={!hydrated} render={<Button {...trigger} />}>
        {bell}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-100 gap-0 overflow-hidden rounded-2xl p-0"
      >
        <div className="flex items-center gap-2 ps-[18px] pe-2.5 pt-2.5 pb-1">
          <PopoverTitle className="font-display flex-1 text-base font-bold">
            {title}
          </PopoverTitle>
          {actions}
        </div>
        <Latest unread={unread > 0} onLeave={close} />
      </PopoverContent>
    </Popover>
  );
}

function Actions({
  unread,
  onLeave,
}: {
  unread: boolean;
  onLeave: () => void;
}) {
  const t = useT("notifications");
  const markAll = useMarkAllRead();
  return (
    <>
      <button
        type="button"
        // Keeps its place while it fades, so nothing beside it moves.
        disabled={!unread || markAll.isPending}
        onClick={() => markAll.mutate()}
        className={cn(TEXT_LINK, "relative", !unread && "invisible opacity-0")}
      >
        {/* Before the words, outside the button, so nothing moves. */}
        {markAll.isPending && (
          <Spinner
            size={14}
            className="absolute -start-5 top-1/2 -translate-y-1/2"
          />
        )}
        {t("markAll")}
      </button>
      <Link
        href={`${PAGE}?tab=settings`}
        onClick={onLeave}
        aria-label={t("settings")}
        title={t("settings")}
        className={buttonVariants({ variant: "icon" })}
      >
        <Ripple />
        <Icon icon={Settings01Icon} size={18} />
      </Link>
    </>
  );
}

/** The latest 5, or why there are none. */
function Latest({
  unread,
  onLeave,
  className,
}: {
  unread: boolean;
  onLeave: () => void;
  className?: string;
}) {
  const t = useT();
  const latest = useLatestNotifications();
  const items = latest.data;

  let id: string;
  let content: ReactNode;
  if (items?.length) {
    id = "list";
    content = (
      <>
        <ul className={cn("flex flex-col px-2 pb-2", className)}>
          <AnimatePresence initial={false}>
            {items.map((item) => (
              <motion.li
                key={item.id}
                initial={{ height: 0 }}
                animate={{ height: "auto" }}
                exit={{ height: 0 }}
                transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
                className="shrink-0 overflow-hidden"
              >
                <Row item={item} onLeave={onLeave} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <div className="border-border flex shrink-0 justify-center border-t p-3">
          <Link
            href={PAGE}
            onClick={onLeave}
            className={cn(TEXT_LINK, "group inline-flex items-center gap-0.5")}
          >
            {t("notifications.seeAll")}
            <Icon
              icon={ArrowRight01Icon}
              size={16}
              flip
              className="transition-transform duration-300 group-hover:translate-x-[3px] rtl:group-hover:-translate-x-[3px]"
            />
          </Link>
        </div>
      </>
    );
  } else if (items) {
    id = "empty";
    content = (
      <Note
        icon={Notification01Icon}
        title={t("notifications.emptyTitle")}
        text={t("notifications.emptyText")}
      />
    );
  } else if (latest.isError) {
    id = "error";
    content = (
      <Note icon={AlertCircleIcon} title={t("notifications.loadFailed")}>
        <Button
          variant="secondary"
          size="sm"
          loading={latest.isFetching}
          onClick={() => void latest.refetch()}
        >
          {t("auth.code.retry")}
        </Button>
      </Note>
    );
  } else {
    id = "loading";
    // Opened before the list arrived. Only unread ones prove there is
    // something to wait for.
    content = unread && (
      <div className="flex flex-col px-2 pb-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex gap-3 p-2.5">
            <Skeleton className="size-10 shrink-0 rounded-xl" />
            <div className="flex flex-1 flex-col gap-2 pt-1">
              <Skeleton className="h-3.5 w-2/3 rounded-full" />
              <Skeleton className="h-3 w-full rounded-full" />
            </div>
            <Skeleton className="mt-1 h-3 w-9 rounded-full" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <Swap id={id} className="flex min-h-0 flex-col">
      {content}
    </Swap>
  );
}

/** What it is about. A sign-in shows the brand it came through. */
function Tile({ item }: { item: Notification }) {
  const { icon, tile } = LOOKS[item.category] ?? LOOKS.orders;
  return (
    <span
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-xl",
        tile,
      )}
    >
      {signInMark(item) ?? (
        <Icon icon={item.type === "password.reset" ? LockPasswordIcon : icon} />
      )}
    </span>
  );
}

function Row({ item, onLeave }: { item: Notification; onLeave: () => void }) {
  const t = useT("notifications");
  const { title, body } = useNotificationText()(item);
  const timeAgo = useTimeAgo();
  const read = useMarkRead();
  const unread = !item.readAt;
  return (
    <Link
      href={item.link}
      onClick={() => {
        if (unread) read.mutate(item.id);
        onLeave();
      }}
      className={cn(
        "hover:bg-muted focus-visible:ring-ring relative flex items-start gap-3 rounded-xl p-2.5 transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset",
        unread && "bg-muted/50",
      )}
    >
      <Ripple />
      <Tile item={item} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm leading-5 font-semibold">{title}</span>
        {body && (
          <span className="text-muted-foreground line-clamp-2 text-[13px] leading-[19px]">
            {body}
          </span>
        )}
      </span>
      <span className="text-faint flex flex-col items-end gap-2 text-xs leading-5 whitespace-nowrap">
        {timeAgo(item.createdAt)}
        <span
          role="img"
          aria-label={t("unread")}
          aria-hidden={!unread}
          className={cn(
            "bg-brand size-2 rounded-full transition-[scale,opacity] duration-300",
            !unread && "scale-0 opacity-0",
          )}
        />
      </span>
    </Link>
  );
}

function Note({
  icon,
  title,
  text,
  children,
}: {
  icon: IconSvgElement;
  title: string;
  text?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5 px-6 pt-5 pb-8 text-center">
      <span className="bg-muted text-muted-foreground mb-1.5 grid size-13 place-items-center rounded-2xl">
        <Icon icon={icon} size={24} />
      </span>
      <p className="text-[15px] font-bold">{title}</p>
      {text && (
        <p className="text-muted-foreground text-[13px] leading-normal">
          {text}
        </p>
      )}
      {children}
    </div>
  );
}
