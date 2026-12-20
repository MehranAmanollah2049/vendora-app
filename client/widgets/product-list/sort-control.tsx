"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import {
  DiscountIcon,
  FireIcon,
  SortByDown01Icon,
  SortByUp01Icon,
  Sorting05Icon,
  SparklesIcon,
  StarIcon,
  Target02Icon,
  Tick02Icon,
  Timer01Icon,
  ViewIcon,
} from "@hugeicons/core-free-icons";
import { useId, useRef, useState } from "react";

import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { useHydrated } from "~/hooks/use-hydrated";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import type { ProductSort } from "~/modules/products/params";
import { Button } from "~/ui/button";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

import { scrollToList } from "./scroll-to-list";

/** The product lists' own. */
export const PRODUCT_SORT_ICONS: Record<ProductSort, IconSvgElement> = {
  relevance: Target02Icon,
  "best-selling": FireIcon,
  newest: SparklesIcon,
  "most-viewed": ViewIcon,
  "top-rated": StarIcon,
  "lowest-price": SortByUp01Icon,
  "highest-price": SortByDown01Icon,
  "biggest-discount": DiscountIcon,
  "ending-soon": Timer01Icon,
};

type Props<S extends string> = {
  sorts: { value: S; label: string; icon: IconSvgElement }[];
  value: S;
  onChange: (sort: S) => void;
};

/** Desktop: every sort as a pill (PRD §4.17). */
export function SortPills<S extends string>({
  sorts,
  value,
  onChange,
  className,
}: Omit<Props<S>, "sorts"> & {
  sorts: Pick<Props<S>["sorts"][number], "value" | "label">[];
  className?: string;
}) {
  const t = useT("list");
  const id = useId();
  const hydrated = useHydrated();
  return (
    <RadioGroup<S>
      aria-labelledby={id}
      value={value}
      onValueChange={(next) => onChange(next)}
      disabled={!hydrated}
      className={cn(
        "border-border flex flex-wrap items-center gap-1 border-b pb-3",
        className,
      )}
    >
      <span
        id={id}
        className="text-muted-foreground me-2 inline-flex items-center gap-1.5 text-[13px] font-medium"
      >
        <Icon icon={Sorting05Icon} size={16} />
        {t("sortBy")}
      </span>
      {sorts.map((sort) => (
        <Radio.Root
          key={sort.value}
          value={sort.value}
          nativeButton
          render={<button type="button" />}
          className="text-muted-foreground hover:bg-muted hover:text-foreground data-checked:border-brand/16 data-checked:bg-brand-soft data-checked:text-link focus-visible:ring-ring data-disabled:not-data-checked:text-faint relative inline-flex h-[34px] items-center rounded-full border border-transparent px-3.5 text-[13px] leading-none font-medium transition-colors duration-200 outline-none focus-visible:ring-2 data-disabled:cursor-not-allowed"
        >
          <Ripple />
          {sort.label}
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}

/** Phones: a button with the current sort that opens a bottom sheet. */
export function SortSheet<S extends string>({
  sorts,
  value,
  onChange,
}: Props<S>) {
  const t = useT("list");
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const current = sorts.find((sort) => sort.value === value)?.label;
  const changed = useRef(false);
  return (
    <>
      <Button
        variant="secondary"
        disabled={!hydrated}
        aria-haspopup="dialog"
        aria-label={`${t("sortBy")}: ${current}`}
        onClick={() => setOpen(true)}
        className="h-10 min-w-0 flex-1"
      >
        <Icon icon={Sorting05Icon} size={16} />
        <span className="text-muted-foreground truncate">{current}</span>
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        // The open sheet locks the page, so the new list is shown from its
        // top once it has closed.
        onOpenChangeComplete={(opened) => {
          if (opened || !changed.current) return;
          changed.current = false;
          scrollToList();
        }}
      >
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader title={t("sortBy")} />
          <ResponsiveDialogBody className="px-2 py-2">
            <RadioGroup<S>
              aria-label={t("sortBy")}
              value={value}
              onValueChange={(next) => {
                changed.current = true;
                onChange(next);
              }}
              className="flex flex-col"
            >
              {sorts.map((sort) => (
                <Radio.Root
                  key={sort.value}
                  value={sort.value}
                  nativeButton
                  render={<button type="button" />}
                  // Also on the current one, which changes nothing.
                  onClick={() => setOpen(false)}
                  className="group/row data-checked:text-link focus-visible:ring-ring relative flex h-11 items-center gap-3 rounded-lg px-3 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2"
                >
                  <Ripple />
                  <span className="bg-muted text-muted-foreground group-data-checked/row:bg-brand-soft group-data-checked/row:text-brand grid size-9 shrink-0 place-items-center rounded-full transition-colors duration-200">
                    <Icon icon={sort.icon} size={18} />
                  </span>
                  <span className="flex-1 truncate">{sort.label}</span>
                  <Icon
                    icon={Tick02Icon}
                    className="text-brand opacity-0 transition-opacity duration-200 group-data-checked/row:opacity-100"
                  />
                </Radio.Root>
              ))}
            </RadioGroup>
          </ResponsiveDialogBody>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
}
