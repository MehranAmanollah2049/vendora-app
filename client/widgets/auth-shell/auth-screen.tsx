import { ArrowLeft02Icon } from "@hugeicons/core-free-icons";
import type { ReactNode, SubmitEventHandler } from "react";

import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

export function AuthTitle({
  title,
  lead,
}: {
  title: ReactNode;
  lead: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <h1 className="text-[26px] leading-[1.15] font-bold tracking-[-0.02em] lg:text-[30px] rtl:leading-[1.4] rtl:tracking-normal">
        {title}
      </h1>
      <p className="text-muted-foreground text-sm leading-[1.55]">{lead}</p>
    </div>
  );
}

/** The buttons: a bar at the bottom on phones, in the column on desktop. */
export function AuthActions({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "bg-background flex shrink-0 flex-col gap-3.5 px-4 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))] lg:gap-6 lg:p-0",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * One step of an auth flow: title and content, then the primary button and
 * the line under it. On phones the content scrolls above a bar that stays at
 * the bottom; on desktop everything flows in one column. Fades up when the
 * step changes.
 */
export function AuthScreen({
  backHref,
  title,
  lead,
  children,
  actions,
  onSubmit,
}: {
  /** Shows the back arrow above the title. */
  backHref?: string;
  title: ReactNode;
  lead: ReactNode;
  children?: ReactNode;
  /** The full-width primary button, and an optional line under it. */
  actions: ReactNode;
  onSubmit?: SubmitEventHandler<HTMLFormElement>;
}) {
  const t = useT("common");
  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className="animate-in fade-in slide-in-from-bottom-2 flex min-h-0 flex-1 flex-col duration-350 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:animate-none max-lg:mx-auto max-lg:w-full max-lg:max-w-[480px] lg:gap-6"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-6 max-lg:overflow-y-auto max-lg:px-4 max-lg:pt-2 max-lg:pb-6">
        {backHref && (
          <Link
            href={backHref}
            aria-label={t("back")}
            className={buttonVariants({
              variant: "icon",
              className: "-ms-3 -mt-2 -mb-2",
            })}
          >
            <Ripple />
            <Icon icon={ArrowLeft02Icon} flip />
          </Link>
        )}
        <AuthTitle title={title} lead={lead} />
        {children}
      </div>
      <AuthActions>{actions}</AuthActions>
    </form>
  );
}
