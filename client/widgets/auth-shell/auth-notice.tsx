"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";

import { cn } from "~/lib/utils";
import { Icon, type IconSvgElement } from "~/ui/icon";

import { AuthActions, AuthTitle } from "./auth-screen";

/** How an auth flow ended (PRD §12.9): an icon tile that pops in, a title and
 * a line, centered. The buttons sit in the bottom bar on phones. */
export function AuthNotice({
  icon,
  tone,
  title,
  lead,
  children,
  actions,
}: {
  icon: IconSvgElement;
  /** `done` is the round green check, `mail` the red tile. */
  tone: "done" | "mail";
  title: ReactNode;
  lead: ReactNode;
  /** A link under the text. */
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="animate-in fade-in slide-in-from-bottom-2 flex min-h-0 flex-1 flex-col duration-350 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:animate-none max-lg:mx-auto max-lg:w-full max-lg:max-w-[480px] lg:gap-4 lg:pb-2">
      <div
        role="status"
        className="flex flex-col items-center gap-4 px-4 pt-4 text-center max-lg:my-auto max-lg:pb-2"
      >
        <motion.span
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", bounce: 0.45, duration: 0.5 }}
          className={cn(
            "grid size-16 place-items-center",
            tone === "done"
              ? "bg-like/10 text-like rounded-full"
              : "bg-brand/10 text-brand rounded-[18px]",
          )}
        >
          <Icon icon={icon} size={tone === "done" ? 30 : 28} />
        </motion.span>
        <AuthTitle title={title} lead={lead} />
        {children}
      </div>
      {actions && <AuthActions className="lg:gap-4">{actions}</AuthActions>}
    </div>
  );
}
