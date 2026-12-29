"use client";

import {
  ArrowDown01Icon,
  Logout01Icon,
  PackageIcon,
  Store01Icon,
  UserCircleIcon,
  UserIcon,
  UserShield01Icon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import { useState } from "react";

import { useHydrated } from "~/hooks/use-hydrated";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Initials } from "~/modules/auth/components/initials";
import { useSignOut } from "~/modules/auth/queries";
import type { User } from "~/modules/auth/types";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";
import { Ripple } from "~/ui/ripple";
import { Spinner } from "~/ui/spinner";
import { HeartIcon } from "~/ui/heart";

const FOCUS =
  "hover:bg-muted focus-visible:ring-ring transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset";
const ROW = cn(
  FOCUS,
  "relative flex h-9 w-full shrink-0 items-center gap-2.5 rounded-lg px-2 text-start text-[13px] font-medium",
);

const LINKS = [
  { key: "account", href: "/account", icon: UserIcon },
  { key: "orders", href: "/account/orders", icon: PackageIcon },
  { key: "wallet", href: "/account/wallet", icon: Wallet01Icon },
  { key: "lists", href: "/account/lists", icon: HeartIcon },
  { key: "profile", href: "/account/profile", icon: UserCircleIcon },
] as const;

const Separator = () => (
  <div aria-hidden className="bg-border mx-2 my-2 h-px shrink-0" />
);

/** `user` is missing until the profile arrives; only their name waits for it. */
export function AccountMenu({ user }: { user: User | undefined }) {
  const t = useT("shell");
  const [open, setOpen] = useState(false);
  const signOut = useSignOut();
  const hydrated = useHydrated();

  const row = ({
    key,
    href,
    icon,
  }: {
    key: (typeof LINKS)[number]["key"] | "sellerPanel" | "adminPanel";
    href: string;
    icon: typeof UserIcon;
  }) => (
    <Link key={key} href={href} onClick={() => setOpen(false)} className={ROW}>
      <Ripple />
      <Icon icon={icon} size={18} className="text-muted-foreground" />
      <span className="pill-center">{t(key)}</span>
    </Link>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        disabled={!hydrated}
        render={
          <Button
            variant="ghost"
            aria-label={t("accountMenu")}
            className="aria-expanded:bg-muted h-9 gap-0.5 ps-2 pe-1 before:absolute before:inset-x-0 before:-inset-y-1"
          />
        }
      >
        <Icon icon={UserIcon} />
        <Icon
          icon={ArrowDown01Icon}
          size={16}
          className="transition-transform duration-200 group-aria-expanded/button:rotate-180"
        />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        aria-label={t("accountMenu")}
        className="w-60 gap-0 p-2"
      >
        <div className="flex items-center gap-2.5 px-2 py-1">
          <Initials
            name={user?.name}
            src={user?.avatarUrl}
            className="size-8 text-xs"
          />
          <span
            className={cn(
              "flex min-w-0 flex-1 flex-col transition-opacity duration-300",
              !user && "opacity-0",
            )}
          >
            <span className="truncate text-[13px] font-semibold">
              {user?.name ?? "\u00a0"}
            </span>
            <span className="text-muted-foreground truncate text-xs">
              {user?.email ?? "\u00a0"}
            </span>
          </span>
        </div>
        <Separator />
        {LINKS.map(row)}
        {(user?.storeId || user?.role === "admin") && (
          <>
            <Separator />
            <span className="text-faint px-2 pt-1 pb-2 text-xs font-medium">
              {t("otherPanels")}
            </span>
            {user.storeId &&
              row({ key: "sellerPanel", href: "/seller", icon: Store01Icon })}
            {user.role === "admin" &&
              row({
                key: "adminPanel",
                href: "/admin",
                icon: UserShield01Icon,
              })}
          </>
        )}
        <Separator />
        <button
          type="button"
          disabled={signOut.isPending}
          onClick={() =>
            signOut.mutate(undefined, { onSuccess: () => setOpen(false) })
          }
          className={cn(ROW, "text-link")}
        >
          <Ripple />
          {signOut.isPending ? (
            <Spinner size={18} />
          ) : (
            <Icon icon={Logout01Icon} size={18} flip />
          )}
          <span className="pill-center">{t("signOut")}</span>
        </button>
      </PopoverContent>
    </Popover>
  );
}
