"use client";

import { Location01Icon } from "@hugeicons/core-free-icons";

import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { useMe } from "~/modules/auth/queries";
import { Icon } from "~/ui/icon";

/** Where to deliver: an orange pill for guests (PRD §12.1).
 * shortcut: links to the addresses page, until the address picker (2C) opens
 * from here and shows the chosen city. */
export function DeliveryPlace() {
  const t = useT("shell");
  const me = useMe();
  return (
    <Link
      href="/account/addresses"
      className={cn(
        "focus-visible:ring-ring ms-auto flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] whitespace-nowrap transition-[opacity,color,background-color] duration-200 outline-none focus-visible:ring-2",
        me.isPending && "invisible opacity-0",
        me.data
          ? "text-muted-foreground hover:text-foreground pe-0"
          : "bg-place text-place-foreground hover:bg-place-hover font-medium",
      )}
    >
      <Icon icon={Location01Icon} size={16} />
      {t("chooseAddress")}
    </Link>
  );
}
