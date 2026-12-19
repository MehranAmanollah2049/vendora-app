"use client";

import { Location01Icon } from "@hugeicons/core-free-icons";

import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { useMe } from "~/modules/auth/queries";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";

/** Where to deliver: an orange pill for guests (PRD §12.1).
 * shortcut: links to the addresses page, until the address picker (2C) opens
 * from here and shows the chosen city. */
export function DeliveryPlace() {
  const t = useT("shell");
  const me = useMe();
  if (me.isPending) {
    return <Skeleton className="ms-auto h-8 w-32 shrink-0 rounded-full" />;
  }
  return (
    <Link
      href="/account/addresses"
      className={cn(
        "animate-in fade-in-0 focus-visible:ring-ring ms-auto flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-2",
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
