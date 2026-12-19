"use client";

import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  FavouriteIcon,
  Logout01Icon,
  PackageIcon,
  Store01Icon,
  UserCircleIcon,
  UserIcon,
  UserShield01Icon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import { useState } from "react";

import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Initials } from "~/modules/auth/components/initials";
import { useSignOut } from "~/modules/auth/queries";
import type { User } from "~/modules/auth/types";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";

const FOCUS =
  "hover:bg-muted focus-visible:ring-ring transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset";
const ROW = cn(
  FOCUS,
  "flex min-h-[42px] w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-start text-sm font-medium",
);

const LINKS = [
  { key: "orders", href: "/account/orders", icon: PackageIcon },
  { key: "wallet", href: "/account/wallet", icon: Wallet01Icon },
  { key: "lists", href: "/account/lists", icon: FavouriteIcon },
  { key: "profile", href: "/account/profile", icon: UserCircleIcon },
] as const;

const Separator = () => (
  <div aria-hidden className="bg-border mx-1 my-1.5 h-px" />
);

export function AccountMenu({ user }: { user: User }) {
  const t = useT("shell");
  const [open, setOpen] = useState(false);
  const signOut = useSignOut();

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
      <Icon icon={icon} className="text-muted-foreground" />
      {t(key)}
    </Link>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            aria-label={t("accountMenu")}
            className="aria-expanded:bg-muted gap-0.5 ps-2 pe-1"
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
        className="w-[300px] gap-0 rounded-2xl p-2"
      >
        <Link
          href="/account"
          onClick={() => setOpen(false)}
          className={cn(FOCUS, "flex items-center gap-3 rounded-xl p-2.5")}
        >
          <Initials name={user.name} className="size-10 text-sm" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-[15px] font-semibold">
              {user.name}
            </span>
            <span className="text-muted-foreground truncate text-[13px]">
              {user.email}
            </span>
          </span>
          <Icon icon={ArrowRight01Icon} size={18} flip className="text-faint" />
        </Link>
        <Separator />
        {LINKS.map(row)}
        {(user.storeId || user.role === "admin") && (
          <>
            <Separator />
            <span className="text-faint px-2.5 pt-2 pb-1 text-xs font-medium">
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
          onClick={() => signOut.mutate()}
          className={cn(ROW, "text-link")}
        >
          <Icon icon={Logout01Icon} />
          {t("signOut")}
        </button>
      </PopoverContent>
    </Popover>
  );
}
