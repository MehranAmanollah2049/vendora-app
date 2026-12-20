"use client";

import { useLocale } from "next-intl";

import { ReactionButton } from "~/components/reaction-button";
import { RollingText } from "~/components/rolling-text";
import { useHydrated } from "~/hooks/use-hydrated";
import type { Locale } from "~/i18n/routing";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import type { VoteState } from "~/modules/reviews/queries";

/** The like and dislike of a review, a question or an answer (PRD §12.4). */
export function Votes({
  state: { known, value, likes, dislikes, vote },
  label,
  title,
  className,
}: {
  state: VoteState;
  label: (kind: "like" | "dislike", count: number) => string;
  /** "Helpful?" before them, on desktop. */
  title?: string;
  className?: string;
}) {
  const locale = useLocale() as Locale;
  const hydrated = useHydrated();
  return (
    <span
      role="group"
      aria-label={title}
      className={cn("flex items-center", className)}
    >
      {title && (
        <span aria-hidden className="me-1 max-md:hidden">
          {title}
        </span>
      )}
      {(
        [
          { kind: "like", of: 1, count: likes, on: "text-like" },
          { kind: "dislike", of: -1, count: dislikes, on: "text-link" },
        ] as const
      ).map(({ kind, of, count, on }) => (
        <ReactionButton
          // A vote from before is just there: only a new one bursts.
          key={`${kind}:${known}`}
          kind={kind}
          on={value === of}
          label={label(kind, count)}
          variant="ghost"
          disabled={!hydrated}
          onClick={() => vote(of)}
          className={cn(
            "text-muted-foreground h-9 gap-[5px] px-2 text-[13px] font-normal max-md:h-8 max-md:px-1.5 [&_svg]:size-4",
            value === of && on,
          )}
        >
          <RollingText text={formatNumber(count, locale)} />
        </ReactionButton>
      ))}
    </span>
  );
}
