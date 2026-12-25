import type { ReactNode } from "react";

import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";

/** The "or" line and the social buttons under it, sharing one row. The
 * auth views place it twice: phones keep it with the fields, above the
 * bottom bar; desktop has it under the primary button (PRD §12.9). */
export function AuthSocial({
  className,
  top,
  children,
}: {
  className?: string;
  /** A full-width button above the row: "Sign in with a passkey". */
  top?: ReactNode;
  children: ReactNode;
}) {
  const t = useT("auth.social");
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className="text-faint before:bg-border after:bg-border flex items-center gap-3 text-[13px] before:h-px before:flex-1 after:h-px after:flex-1">
        {t("or")}
      </div>
      {/* `top` brings its own gap, so a late one opens without a jump. */}
      <div className="flex flex-col">
        {top}
        <div className="grid auto-cols-fr grid-flow-col gap-2.5">
          {children}
        </div>
      </div>
    </div>
  );
}
