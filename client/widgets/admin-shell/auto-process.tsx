"use client";

import { Settings02Icon } from "@hugeicons/core-free-icons";

import { LoadingText } from "~/components/loading-text";
import { ADMIN_NAV } from "~/config/nav";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { useAdminSummary } from "~/modules/admin/queries";
import { QUEUES } from "~/modules/admin/types";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

/** Items waiting in every queue. */
export function useWaitingCount() {
  const waiting = useAdminSummary().data?.waiting;
  return waiting && QUEUES.reduce((sum, q) => sum + waiting[q].count, 0);
}

/** "On · 10 s" with a green dot while items wait ("On" with nothing to
 * move), or "Off" with a grey one. `dark`: on the
 * black strip, so its skeleton is a light-on-dark one. */
export function AutoState({
  className,
  dark = false,
}: {
  className?: string;
  dark?: boolean;
}) {
  const t = useT("admin.auto");
  const auto = useAdminSummary().data?.autoProcess;
  const count = useWaitingCount();
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <i
        aria-hidden
        className={cn(
          "size-2 shrink-0 rounded-full transition-[background-color,box-shadow] duration-300",
          auto?.enabled
            ? "bg-live shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-live)_22%,transparent)]"
            : "bg-faint",
        )}
      />
      <LoadingText
        text={
          auto &&
          (!auto.enabled
            ? t("off")
            : count
              ? t("on", { seconds: auto.intervalSec })
              : t("onIdle"))
        }
        className={cn(
          "w-14",
          dark &&
            "[--skeleton-shine:rgb(255_255_255/0.2)] [--skeleton:rgb(255_255_255/0.1)]",
        )}
      />
    </span>
  );
}

/** One line under "Auto-process" on the phone menu. */
export function AutoLine() {
  const t = useT("admin.auto");
  const enabled = useAdminSummary().data?.autoProcess.enabled;
  const count = useWaitingCount();
  return (
    <LoadingText
      text={
        count === undefined
          ? undefined
          : enabled
            ? t("moving", { count })
            : t("waiting")
      }
      className="w-40"
    />
  );
}

/** The black Auto-process strip of the desktop sidebar, with "Change". */
export function AutoStrip() {
  const t = useT("admin.auto");
  return (
    <div className="bg-foreground text-background mx-3 mb-3 flex items-center justify-between gap-3 rounded-xl py-3.5 ps-4 pe-3.5">
      <p className="flex flex-col gap-1">
        <span className="text-faint text-xs">{t("title")}</span>
        <AutoState dark className="text-[15px] leading-none font-semibold" />
      </p>
      <Link
        href={ADMIN_NAV.settings.href}
        className="focus-visible:ring-background relative flex h-8 items-center gap-1.5 overflow-hidden rounded-lg bg-white/14 px-3 text-[13px] font-semibold transition-colors duration-200 outline-none hover:bg-white/24 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-current"
      >
        <Ripple />
        <Icon icon={Settings02Icon} size={16} />
        {t("change")}
      </Link>
    </div>
  );
}
