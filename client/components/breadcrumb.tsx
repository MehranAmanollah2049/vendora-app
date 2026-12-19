import { ArrowRight01Icon, Home01Icon } from "@hugeicons/core-free-icons";

import type { ReactNode } from "react";

import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { Icon } from "~/ui/icon";

/** Home › the levels between › the page the visitor is on. */
export function Breadcrumb({
  parents = [],
  page,
}: {
  parents?: { href: string; name: string }[];
  page: ReactNode;
}) {
  const t = useT("shell");
  return (
    <nav aria-label={t("breadcrumb")} className="-ms-1.5">
      <ol className="text-muted-foreground flex items-center gap-0.5 text-[13px] leading-5">
        <li>
          <Link
            href="/"
            aria-label={t("home")}
            className="hover:bg-muted hover:text-foreground focus-visible:ring-ring grid size-7 place-items-center rounded-lg transition-colors duration-200 outline-none focus-visible:ring-2"
          >
            <Icon icon={Home01Icon} size={17} />
          </Link>
        </li>
        {parents.map(({ href, name }) => (
          <li key={href} className="flex items-center gap-0.5">
            <Icon
              icon={ArrowRight01Icon}
              size={14}
              flip
              className="text-faint"
            />
            <Link
              href={href}
              className="hover:bg-muted hover:text-foreground focus-visible:ring-ring flex h-7 items-center rounded-lg px-1.5 transition-colors duration-200 outline-none focus-visible:ring-2"
            >
              {name}
            </Link>
          </li>
        ))}
        <li className="flex items-center gap-0.5">
          <Icon icon={ArrowRight01Icon} size={14} flip className="text-faint" />
          <span
            aria-current="page"
            className="text-foreground px-1.5 font-medium"
          >
            {page}
          </span>
        </li>
      </ol>
    </nav>
  );
}
