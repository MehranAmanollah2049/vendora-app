import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import type { ReactNode } from "react";

import { Link } from "~/i18n/navigation";
import { Icon } from "~/ui/icon";

/** An inline red link with a chevron that slides on hover ("Details ›"). */
export function MoreLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group/link text-link hover:text-link-hover focus-visible:ring-ring relative inline-flex shrink-0 items-center gap-0.5 rounded-sm text-[13px] font-medium transition-colors duration-200 outline-none before:absolute before:-inset-x-2 before:-inset-y-3 focus-visible:ring-2 md:text-sm"
    >
      {children}
      <Icon
        icon={ArrowRight01Icon}
        size={16}
        flip
        className="transition-transform duration-300 group-hover/link:translate-x-[3px] rtl:group-hover/link:-translate-x-[3px]"
      />
    </Link>
  );
}
