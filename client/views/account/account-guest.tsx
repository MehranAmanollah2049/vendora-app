"use client";

import { UserCircleIcon } from "@hugeicons/core-free-icons";

import { LanguageButton } from "~/components/language-button";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { useSaveLocale } from "~/modules/auth/queries";
import { withReturnTo } from "~/modules/auth/return-to";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

import { AccountTopBar, GROUP, GROUP_TITLE } from "./account-home";

/** The Account tab signed out (board `MobileAccountGuest`): the sign-in card
 * and the language. Desktop shows the card alone, the header has the rest. */
export function AccountGuest() {
  const t = useT();
  const saveLocale = useSaveLocale();
  return (
    <div
      data-grouped
      className="flex flex-1 flex-col md:mx-auto md:w-full md:max-w-[480px] md:py-10"
    >
      <AccountTopBar />
      <div className="bg-background md:border-border mx-4 mt-2 mb-1 flex flex-col items-center gap-2 rounded-2xl px-5 pt-7 pb-5 text-center md:border">
        <span className="bg-muted text-muted-foreground mb-1 grid size-16 place-items-center rounded-full">
          <Icon icon={UserCircleIcon} size={28} />
        </span>
        <h2 className="font-display text-xl font-bold">
          {t("shell.guest.title")}
        </h2>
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
      <div className="md:hidden">
        <h2 className={GROUP_TITLE}>{t("shell.settings")}</h2>
        <div className={GROUP}>
          <LanguageButton as="row" onPick={saveLocale} />
        </div>
      </div>
    </div>
  );
}
