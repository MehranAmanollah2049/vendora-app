"use client";

import { FilterHorizontalIcon } from "@hugeicons/core-free-icons";
import { useRef, useState, type ReactNode } from "react";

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
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";

import { scrollToList } from "./scroll-to-list";

/** Phones: a button that opens the filters over the whole screen. They apply
 * at once; the button at the bottom says what is left. */
export function FilterSheet({
  filters,
  active,
  clear,
  done,
  children,
}: {
  /** What is on; another object once it changes. */
  filters: object;
  /** How many filters are on. */
  active: number;
  clear: ReactNode;
  /** The closing button: "Show 12 products". */
  done: ReactNode;
  /** The filters, once they are there. */
  children: ReactNode;
}) {
  const t = useT("filters");
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const before = useRef(filters);
  return (
    <>
      <Button
        variant="secondary"
        disabled={!hydrated || !children}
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
          if (!opened && before.current !== filters) scrollToList();
        }}
      >
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader title={t("title")} actions={clear} />
          <ResponsiveDialogBody className="px-4 py-0">
            {children}
          </ResponsiveDialogBody>
          <ResponsiveDialogFooter>
            <Button size="lg" onClick={() => setOpen(false)}>
              <span>{done}</span>
            </Button>
          </ResponsiveDialogFooter>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
}
