"use client";

import { TranslationIcon } from "@hugeicons/core-free-icons";
import { useState } from "react";

import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Icon } from "~/ui/icon";

type Post = { original: { lang: string } | null };

/** A post in the page's language, or as written once the person asks
 * (PRD §4.15): `text` to show, the `lang` to mark it with, and the
 * "Translated · Show original" line (nothing when it isn't translated). */
export function useOriginal<T extends Post>(post: T, className?: string) {
  const t = useT("posts");
  const [shown, setShown] = useState(false);
  const original = shown ? post.original : null;
  return {
    text: { ...post, ...original },
    lang: original?.lang,
    toggle: post.original && (
      <p
        className={cn(
          "text-muted-foreground flex items-center gap-1.5 text-xs md:text-[13px]",
          className,
        )}
      >
        <Icon icon={TranslationIcon} size={14} className="shrink-0" />
        {t(shown ? "original" : "translated")}
        <span aria-hidden>·</span>
        <button
          type="button"
          onClick={() => setShown(!shown)}
          className="text-link hover:text-link-hover focus-visible:ring-ring relative rounded-sm font-medium transition-colors duration-200 outline-none before:absolute before:-inset-x-2 before:-inset-y-3.5 focus-visible:ring-2 md:before:hidden"
        >
          {t(shown ? "showTranslation" : "showOriginal")}
        </button>
      </p>
    ),
  };
}
