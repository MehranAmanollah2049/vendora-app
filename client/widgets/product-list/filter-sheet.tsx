"use client";

import { FilterHorizontalIcon } from "@hugeicons/core-free-icons";
import { useRef, useState, type ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { CountPill } from "~/components/filter-controls";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { useHydrated } from "~/hooks/use-hydrated";
import { useT } from "~/i18n/use-t";
import { scrollToTop } from "~/lib/scroll-to-top";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";

import { FilterPanel, type FilterProps } from "./filter-panel";

/** Phones: a button that opens the filters over the whole screen. They apply
 * at once; the button at the bottom says what is left. */
export function FilterSheet({
  facets,
  filters,
  onChange,
  onAim,
  active,
  total,
  clear,
}: Omit<FilterProps, "facets"> & {
  facets: FilterProps["facets"] | undefined;
  /** How many filters are on. */
  active: number;
  total: number;
  clear: ReactNode;
}) {
  const t = useT("filters");
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const before = useRef(filters);
  return (
    <>
      <Button
        variant="secondary"
        disabled={!hydrated || !facets}
        aria-haspopup="dialog"
        onClick={() => {
          before.current = filters;
          setOpen(true);
        }}
        className="h-10 min-w-0 flex-1 font-semibold"
      >
        <Icon icon={FilterHorizontalIcon} size={16} />
        {t("title")}
        <CountPill count={active} />
      </Button>
      <ResponsiveDialog
        full
        open={open}
        onOpenChange={setOpen}
        // The open sheet locks the page, so the new list is shown from its
        // top once it has closed.
        onOpenChangeComplete={(opened) => {
          if (!opened && before.current !== filters) scrollToTop();
        }}
      >
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader title={t("title")} actions={clear} />
          <ResponsiveDialogBody className="px-4 py-0">
            {facets && (
              <FilterPanel
                facets={facets}
                filters={filters}
                onChange={onChange}
                onAim={onAim}
              />
            )}
          </ResponsiveDialogBody>
          <ResponsiveDialogFooter>
            <Button size="lg" onClick={() => setOpen(false)}>
              <span>
                {t.rich("show", {
                  count: total,
                  n: () => <AnimatedNumber value={total} />,
                })}
              </span>
            </Button>
          </ResponsiveDialogFooter>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
}
