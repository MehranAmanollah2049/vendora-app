"use client";

import { useLocale } from "next-intl";

import { ReactionButton } from "~/components/reaction-button";
import { RollingText } from "~/components/rolling-text";
import { useHydrated } from "~/hooks/use-hydrated";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";

import { useStoreLike } from "../queries";
import type { StoreCardData } from "../types";

/** A store's like (PRD §12.10): a heart and its count, outlined on the store's
 * page, where phones also say it in words. */
export function LikeButton({
  store,
  outlined = false,
  className,
}: {
  store: Pick<StoreCardData, "slug" | "name" | "likes">;
  outlined?: boolean;
  className?: string;
}) {
  const t = useT("store");
  const locale = useLocale() as Locale;
  const hydrated = useHydrated();
  const { known, liked, likes, toggle } = useStoreLike(store);
  return (
    <ReactionButton
      // A like from before is just there: only a new one bursts.
      key={String(known)}
      kind="save"
      on={liked}
      label={t("like", { name: store.name, count: likes })}
      variant={outlined ? "secondary" : "ghost"}
      disabled={!hydrated}
      onClick={toggle}
      className={cn(
        "h-10 font-semibold",
        outlined ? "gap-[7px] px-3.5" : "gap-[5px] px-2.5 text-[13px]",
        liked && "text-link hover:bg-brand-soft",
        outlined &&
          liked &&
          "bg-brand-soft shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-brand)_25%,transparent)]",
        className,
      )}
    >
      {outlined && (
        <span className="md:hidden">{t(liked ? "liked" : "likeIt")}</span>
      )}
      {/* In full, "12.4K" wouldn't move with one like. */}
      <RollingText text={formatNumber(likes, locale)} />
    </ReactionButton>
  );
}
