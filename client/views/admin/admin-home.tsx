"use client";

import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  RepeatIcon,
} from "@hugeicons/core-free-icons";

import { LoadingText } from "~/components/loading-text";
import { LogoMark } from "~/components/logo";
import { ACCOUNT_NAV, ADMIN_GROUPS, ADMIN_NAV } from "~/config/nav";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { useMe } from "~/modules/auth/queries";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { CountBadge } from "~/widgets/account-shell/count-badge";
import { useAdminBadges } from "~/widgets/admin-shell/admin-sidebar";
import { AutoLine, AutoState } from "~/widgets/admin-shell/auto-process";
import { BackButton } from "~/widgets/phone-bars/back-button";

import { GROUP, GROUP_TITLE } from "../account/account-home";

const ROW =
  "bg-background hover:bg-muted focus-visible:ring-ring relative flex min-h-[50px] w-full items-center gap-3 px-3.5 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset";
const CHEVRON = (
  <Icon
    icon={ArrowRight01Icon}
    size={18}
    flip
    className="text-faint shrink-0"
  />
);

/**
 * The phone admin menu (PRD §12.8, board `MobileAdmin`), iPhone-Settings
 * style like the seller menu: "Admin panel" with the admin, the black
 * Auto-process card (opens Settings), the pages in groups with the queue
 * counts, and the way back to the account.
 */
export function AdminHome() {
  const t = useT("admin");
  const me = useMe().data;
  const badges = useAdminBadges();

  return (
    <div data-grouped className="flex flex-1 flex-col pb-6">
      <div className="bg-background border-border sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)]">
        <div className="flex h-14 items-center gap-1 px-2">
          <BackButton href={ACCOUNT_NAV.overview.href} />
          <h1 className="min-w-0 flex-1 truncate text-[17px] font-bold">
            {t("short")}
          </h1>
        </div>
      </div>

      <div className="bg-background mx-4 mt-3 flex items-center gap-3.5 rounded-2xl p-3.5">
        <LogoMark size={52} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-display truncate text-[17px] font-bold">
            {t("title")}
          </span>
          <span className="text-muted-foreground truncate text-[13px]">
            <LoadingText
              text={me && `${me.name} · ${me.email}`}
              className="w-44"
            />
          </span>
        </span>
      </div>

      <Link
        href={ADMIN_NAV.settings.href}
        className="bg-foreground text-background focus-visible:ring-ring relative mx-4 mt-3 flex items-center gap-3 overflow-hidden rounded-2xl p-3.5 outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
      >
        <Ripple />
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/12">
          <Icon icon={RepeatIcon} size={20} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className="text-[15px] font-semibold">{t("auto.title")}</b>
          <small className="text-faint truncate text-xs">
            <AutoLine />
          </small>
        </span>
        <AutoState className="text-[13px] font-semibold whitespace-nowrap" />
      </Link>

      {Object.entries(ADMIN_GROUPS).map(([group, pages]) => (
        <section key={group}>
          <h2 className={GROUP_TITLE}>
            {t(`groups.${group as keyof typeof ADMIN_GROUPS}`)}
          </h2>
          <div className={GROUP}>
            {pages.map((key) => (
              <Link key={key} href={ADMIN_NAV[key].href} className={ROW}>
                <Ripple />
                <span className="bg-foreground text-background grid size-[30px] shrink-0 place-items-center rounded-md">
                  <Icon icon={ADMIN_NAV[key].icon} size={18} />
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {t(`nav.${key}`)}
                </span>
                {key in badges && (
                  <CountBadge
                    count={badges[key] ?? 0}
                    className="h-[22px] min-w-[22px] px-[7px] text-xs"
                  />
                )}
                {CHEVRON}
              </Link>
            ))}
          </div>
        </section>
      ))}

      <div className={cn(GROUP, "mt-6")}>
        <Link href={ACCOUNT_NAV.overview.href} className={ROW}>
          <Ripple />
          <span className="bg-foreground text-background grid size-[30px] shrink-0 place-items-center rounded-md">
            <Icon icon={ArrowLeft01Icon} size={18} flip />
          </span>
          <span className="min-w-0 flex-1 truncate">{t("backToAccount")}</span>
          {CHEVRON}
        </Link>
      </div>
    </div>
  );
}
