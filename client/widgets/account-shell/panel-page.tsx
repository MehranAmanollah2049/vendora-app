import type { ReactNode } from "react";

import { BackButton } from "~/widgets/phone-bars/back-button";

/** One user panel page (PRD §12.6): the phone app bar (back to `back`, the
 * account home by default, the title and an optional one-icon `action`) and
 * the desktop title row, or `heading` in its place on every screen. */
export function PanelPage({
  title,
  back = "/account",
  heading,
  action,
  children,
}: {
  title: string;
  back?: string;
  heading?: ReactNode;
  /** Phones: the app bar's icon button. */
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <>
      <div className="bg-background border-border sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] md:hidden">
        <div className="flex h-14 items-center gap-1 px-2">
          <BackButton href={back} />
          <h1 className="min-w-0 flex-1 truncate text-[17px] font-bold">
            {title}
          </h1>
          {action}
        </div>
      </div>
      {heading ?? (
        <h1 className="flex min-h-11 items-center text-[26px] font-bold max-md:hidden">
          {title}
        </h1>
      )}
      {children}
    </>
  );
}
