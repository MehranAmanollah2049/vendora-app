"use client";

import { GitCompareIcon } from "@hugeicons/core-free-icons";

import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";

import {
  togglePick,
  usePick,
  type CompareCategory,
  type CompareItem,
} from "../compare-tray";

/** Puts a product in the compare tray and takes it out (PRD §12.4), red while
 * it is in. It leaves when the tray is full, without a word. */
export function CompareButton({
  item,
  category,
  className,
}: {
  item: CompareItem;
  category: CompareCategory;
  className?: string;
}) {
  const t = useT("compare");
  // `null` until React runs.
  const pick = usePick(item.id, category.slug);
  return (
    <Button
      variant="icon"
      disabled={pick === null}
      aria-label={t("add", { title: item.title })}
      aria-pressed={pick === "on"}
      onClick={() => togglePick(item, category)}
      className={cn(
        "aria-pressed:text-brand transition-[color,scale,visibility] motion-reduce:transition-none",
        "text-badge-text",
        pick === "full" && "invisible scale-0",
        className,
      )}
    >
      <Icon icon={GitCompareIcon} size={20} />
    </Button>
  );
}
