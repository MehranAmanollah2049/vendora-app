"use client";

import { AlertCircleIcon, UserCircleIcon } from "@hugeicons/core-free-icons";

import { EmptyState } from "~/components/empty-state";
import { LanguageButton } from "~/components/language-button";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { ByViewer } from "~/modules/auth/components/by-viewer";
import { Initials } from "~/modules/auth/components/initials";
import { useMe, useSaveLocale, useSignOut } from "~/modules/auth/queries";
import { withReturnTo } from "~/modules/auth/return-to";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";

/**
 * The Account tab (PRD §12.6, board `MobileAccountGuest`): guests get the
 * sign-in card.
 * shortcut: signed in, only who you are, the language and sign out, until the
 * account home (8A) is built.
 */
export function AccountView() {
  const t = useT();
  const me = useMe();
  const signOut = useSignOut();
  const saveLocale = useSaveLocale();

  const signOutRow = (
    <div className="md:border-border mx-4 mt-6 overflow-hidden rounded-[14px] md:border">
      <button
        type="button"
        disabled={signOut.isPending}
        onClick={() => signOut.mutate()}
        className="bg-background text-link hover:bg-muted focus-visible:ring-ring relative flex min-h-[50px] w-full items-center justify-center text-[15px] font-semibold transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset"
      >
        <Ripple />
        {t("shell.signOut")}
      </button>
    </div>
  );

  return (
    <div
      data-grouped
      className="flex flex-1 flex-col md:mx-auto md:w-full md:max-w-[480px] md:py-10"
    >
      <div className="bg-background border-border sticky top-0 z-30 border-b px-4 pt-[env(safe-area-inset-top)] md:static md:border-0">
        <h1 className="flex h-14 items-center text-xl font-bold">
          {t("shell.account")}
        </h1>
      </div>
      {me.isError ? (
        <EmptyState
          icon={AlertCircleIcon}
          title={t("auth.errors.generic")}
          action={
            <Button variant="secondary" onClick={() => void me.refetch()}>
              {t("auth.code.retry")}
            </Button>
          }
        />
      ) : (
        <ByViewer
          guest={
            <div className="bg-background md:border-border mx-4 mt-2 mb-1 flex flex-col items-center gap-2 rounded-2xl px-5 pt-7 pb-5 text-center md:border">
              <span className="bg-muted text-muted-foreground mb-1 grid size-16 place-items-center rounded-full">
                <Icon icon={UserCircleIcon} size={28} />
              </span>
              <h2 className="text-xl font-bold">{t("shell.guest.title")}</h2>
              <p className="text-muted-foreground mb-2 leading-normal">
                {t("shell.guest.lead")}
              </p>
              <Link
                href={withReturnTo("/login", "/account")}
                className={buttonVariants({ size: "lg", className: "w-full" })}
              >
                <Ripple />
                {t("shell.guest.action")}
              </Link>
            </div>
          }
          loading={
            <div className="bg-background md:border-border mx-4 mt-3 flex items-center gap-3.5 rounded-2xl p-3.5 md:border">
              <Skeleton className="size-13 rounded-full" />
              <div className="flex flex-1 flex-col gap-2.5">
                <Skeleton className="h-4 w-32 rounded-full" />
                <Skeleton className="h-3 w-44 rounded-full" />
              </div>
            </div>
          }
          member={(user) => (
            <div className="bg-background md:border-border mx-4 mt-3 flex items-center gap-3.5 rounded-2xl p-3.5 md:border">
              <Initials name={user.name} className="size-13 text-[17px]" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="font-display truncate text-[17px] font-bold">
                  {user.name}
                </span>
                <span className="text-muted-foreground truncate text-[13px]">
                  {user.email}
                </span>
              </span>
            </div>
          )}
        />
      )}
      <h2 className="text-muted-foreground px-8 pt-[22px] pb-[7px] font-sans text-[13px] font-medium">
        {t("shell.settings")}
      </h2>
      <div className="md:border-border mx-4 overflow-hidden rounded-[14px] md:border">
        <LanguageButton as="row" onPick={saveLocale} />
      </div>
      <ByViewer loading={signOutRow} />
    </div>
  );
}
