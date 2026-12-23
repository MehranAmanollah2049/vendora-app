"use client";

import { Calendar03Icon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { useState } from "react";
import type { Matcher } from "react-day-picker";

import { PHONE_QUERY, useMediaQuery } from "~/hooks/use-media-query";
import type { Locale } from "~/i18n/routing";
import { formatDate } from "~/lib/dates";
import { cn } from "~/lib/utils";
import { Button } from "~/ui/button";
import { Calendar } from "~/ui/calendar";
import { Icon } from "~/ui/icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";
import { selectTriggerClass } from "~/ui/select";

import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "./responsive-dialog";

/**
 * A day, picked on a month calendar: a popover under the field on desktop,
 * a bottom sheet on phones (PRD §14.4). `none` adds a choice for no day at
 * all ("No end date"), shown in the field when `value` is `null`.
 */
export function DateField({
  id,
  label,
  value,
  onChange,
  disabled,
  none,
  invalid,
}: {
  id: string;
  /** The sheet's title. */
  label: string;
  value: Date | null;
  onChange: (day: Date | null) => void;
  disabled?: Matcher | Matcher[];
  none?: string;
  invalid?: boolean;
}) {
  const locale = useLocale() as Locale;
  const phone = useMediaQuery(PHONE_QUERY) === true;
  const [open, setOpen] = useState(false);
  const pick = (day: Date | null) => {
    onChange(day);
    setOpen(false);
  };

  const trigger = {
    id,
    type: "button" as const,
    "aria-invalid": invalid || undefined,
    "aria-describedby": invalid ? `${id}-error` : undefined,
    "data-size": "md",
    className: selectTriggerClass,
    children: (
      <>
        <span className="flex-1 truncate text-start">
          {value ? formatDate(value.toISOString(), locale) : none}
        </span>
        <Icon
          icon={Calendar03Icon}
          size={18}
          className="text-muted-foreground"
        />
      </>
    ),
  };
  const calendar = (
    <Calendar
      locale={locale}
      selected={value ?? undefined}
      onSelect={pick}
      disabled={disabled}
      className="mx-auto"
    />
  );
  const noneButton = none && (
    <Button
      variant="secondary"
      aria-pressed={value === null}
      onClick={() => pick(null)}
      className={cn(
        "w-full",
        value === null && "shadow-[0_0_0_1px_var(--color-foreground)]",
      )}
    >
      {none}
    </Button>
  );

  if (!phone) {
    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger {...trigger} />
        <PopoverContent align="start" className="w-auto gap-3 p-3">
          {calendar}
          {noneButton}
        </PopoverContent>
      </Popover>
    );
  }
  return (
    <>
      <button
        {...trigger}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      />
      <ResponsiveDialog open={open} onOpenChange={setOpen}>
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader title={label} />
          <ResponsiveDialogBody className="items-center py-3">
            {calendar}
          </ResponsiveDialogBody>
          {noneButton && (
            <ResponsiveDialogFooter>{noneButton}</ResponsiveDialogFooter>
          )}
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
}
