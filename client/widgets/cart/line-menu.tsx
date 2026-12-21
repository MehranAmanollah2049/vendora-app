"use client";

import {
  BookmarkIcon,
  Delete02Icon,
  MoreHorizontalIcon,
} from "@hugeicons/core-free-icons";
import { useState } from "react";

import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { PHONE_QUERY, useMediaQuery } from "~/hooks/use-media-query";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";
import { Ripple } from "~/ui/ripple";

const ROW =
  "focus-visible:ring-ring relative flex h-12 w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset sm:h-10";

/** The ⋯ of a cart line: a popover on desktop, a sheet on phones. */
export function LineMenu({
  name,
  onSave,
  onRemove,
}: {
  name: string;
  onSave: () => void;
  onRemove: () => void;
}) {
  const t = useT("cart");
  const phone = useMediaQuery(PHONE_QUERY) === true;
  const [open, setOpen] = useState(false);
  const pick = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  const trigger = {
    variant: "icon",
    "aria-label": t("options", { name }),
    className: "text-faint aria-expanded:before:bg-muted",
  } as const;
  const rows = (
    <>
      <button
        type="button"
        onClick={pick(onSave)}
        className={cn(ROW, "hover:bg-muted")}
      >
        <Ripple />
        <Icon icon={BookmarkIcon} size={18} className="text-muted-foreground" />
        {t("saveForLater")}
      </button>
      <button
        type="button"
        onClick={pick(onRemove)}
        className={cn(ROW, "text-link hover:bg-brand-soft")}
      >
        <Ripple />
        <Icon icon={Delete02Icon} size={18} />
        {t("remove")}
      </button>
    </>
  );
  const dots = <Icon icon={MoreHorizontalIcon} size={18} />;
  if (phone) {
    return (
      <>
        <Button
          {...trigger}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          {dots}
        </Button>
        <ResponsiveDialog open={open} onOpenChange={setOpen}>
          <ResponsiveDialogContent>
            <ResponsiveDialogHeader
              title={<span className="line-clamp-1">{name}</span>}
            />
            <ResponsiveDialogBody className="gap-0 px-3 pb-5">
              {rows}
            </ResponsiveDialogBody>
          </ResponsiveDialogContent>
        </ResponsiveDialog>
      </>
    );
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button {...trigger} />}>{dots}</PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={t("options", { name })}
        className="w-52 gap-0"
      >
        {rows}
      </PopoverContent>
    </Popover>
  );
}
