"use client";

import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import type { ReactNode } from "react";

import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatNumber } from "~/lib/numbers";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { useNoActiveTab } from "~/widgets/phone-bars/no-active-tab";

/** The two actions: side by side, sharing the width on phones. */
export const ACTION = "font-semibold max-md:h-12 max-md:flex-1";
/** These two pages' main action is red, not black (PRD §12.15). */
export const RED_ACTION = `${ACTION} bg-brand hover:bg-link`;

/** The centered frame of the not-found and error pages (PRD §12.15, boards
 * `NotFound`, `ServerError` and their `Mobile…`). */
export function StatusPage({
  code,
  eyebrow,
  title,
  text,
  children,
}: {
  code: number;
  eyebrow: string;
  title: string;
  text: string;
  children: ReactNode;
}) {
  const t = useT("common");
  const locale = useLocale() as Locale;
  useNoActiveTab();
  return (
    <>
      <div className="bg-background border-border sticky top-0 z-30 border-b px-2 pt-[env(safe-area-inset-top)] md:hidden">
        <div className="flex h-14 items-center">
          <Link
            href="/"
            aria-label={t("back")}
            className={buttonVariants({ variant: "icon" })}
          >
            <Ripple />
            <Icon icon={ArrowLeft01Icon} size={22} flip />
          </Link>
        </div>
      </div>
      <section
        aria-labelledby="status-title"
        className="animate-in fade-in-0 slide-in-from-bottom-2 mx-auto flex w-full max-w-[720px] flex-col items-center px-4 pt-6 pb-4 text-center duration-400 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:animate-none md:pt-16 md:pb-24"
      >
        <p
          aria-hidden
          className="font-display mt-1 mb-[22px] flex items-end gap-1.5 text-[88px] leading-none font-bold tracking-[-0.06em] md:mt-2 md:mb-[30px] md:text-[128px]"
        >
          {/* Cut to the baseline, so the dot sits on it in every font. Yekan
              Heavy draws its digits .07em below it. */}
          <span className="[text-box:trim-both_cap_alphabetic] rtl:mb-[.07em] rtl:[font-family:var(--font-yekan-heavy)]">
            {formatNumber(code, locale)}
          </span>
          <span className="bg-brand size-3.5 animate-[code-dot_2.4s_ease-in-out_infinite] rounded-full motion-reduce:animate-none md:size-5" />
        </p>
        <p className="text-muted-foreground mb-3 flex items-center gap-2 text-[13px] font-medium">
          <span aria-hidden className="bg-brand size-1.5 rounded-full" />
          {eyebrow}
        </p>
        <h1
          id="status-title"
          className="text-[26px] leading-[1.15] font-bold tracking-[-0.03em] md:text-[32px]"
        >
          {title}
        </h1>
        <p className="text-muted-foreground mt-3 max-w-[520px] text-sm leading-[1.6] md:text-[15px]">
          {text}
        </p>
        {children}
      </section>
    </>
  );
}
