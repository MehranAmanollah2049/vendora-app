import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import type { ReactNode } from "react";

import { Link } from "~/i18n/navigation";
import { cn } from "~/lib/utils";
import { Icon } from "~/ui/icon";

export const authLinkClass =
  "group text-link hover:text-link-hover focus-visible:ring-ring inline-flex items-center gap-0.5 rounded-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2";

/** A red link whose arrow slides on hover. */
export function AuthLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={cn(authLinkClass, className)}>
      {children}
      <Icon
        icon={ArrowRight01Icon}
        size={14}
        flip
        className="transition-transform duration-300 group-hover:translate-x-[3px] rtl:group-hover:-translate-x-[3px]"
      />
    </Link>
  );
}

/** The line under the button that switches between sign-in and sign-up. */
export function AuthSwitch({
  question,
  href,
  children,
}: {
  question: string;
  href: string;
  children: ReactNode;
}) {
  return (
    <p className="text-muted-foreground flex items-center justify-center gap-1.5 text-sm">
      {question}
      <AuthLink href={href}>{children}</AuthLink>
    </p>
  );
}
