"use client";

import { Location01Icon } from "@hugeicons/core-free-icons";

import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { ByViewer } from "~/modules/auth/components/by-viewer";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

/** Where to deliver: an orange pill for guests (PRD §12.1).
 * shortcut: links to the addresses page, until the address picker (2C) opens
 * from here and shows the chosen city. */
export function DeliveryPlace() {
  const t = useT("shell");
  const place = (className: string) => (
    <Link
      href="/account/addresses"
      className={cn(
        "focus-visible:ring-ring relative flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-2",
        className,
      )}
    >
      <Ripple />
      <Icon icon={Location01Icon} size={16} />
      {t("chooseAddress")}
    </Link>
  );
  const plain = place(
    "text-muted-foreground hover:text-foreground pe-0 [&>[data-ripple]]:-end-3",
  );
  return (
    <ByViewer
      className="ms-auto shrink-0"
      guest={place(
        "bg-place text-place-foreground hover:bg-place-hover font-medium",
      )}
      member={() => plain}
    />
  );
}
