"use client";

import { ArrowDown01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useState } from "react";

import { PHONE_QUERY, useMediaQuery } from "~/hooks/use-media-query";
import { cn } from "~/lib/utils";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  selectTriggerClass,
} from "~/ui/select";

import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
} from "./responsive-dialog";

export type SelectOption = { value: string; label: string; disabled?: boolean };

/** More options than this open a bottom sheet on phones (PRD §14.6). */
const SHEET_FROM = 7;

/**
 * One-value select (PRD §14.6): shadcn `Select` everywhere, except on
 * phones with a long list, where the same trigger opens a bottom sheet of
 * rows (`ResponsiveDialog`, so it slides and swipes like every sheet).
 */
export function ResponsiveSelect({
  value,
  onValueChange,
  options,
  label,
  placeholder,
  size = "md",
  sheet = false,
  className,
}: {
  value: string | null;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  /** The field's name: the trigger's accessible name and the sheet title. */
  label: string;
  placeholder?: string;
  size?: "sm" | "md";
  /** Always a bottom sheet on phones, so filters in one row match. */
  sheet?: boolean;
  className?: string;
}) {
  const phone = useMediaQuery(PHONE_QUERY) === true;
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.value === value);

  if (!phone || (!sheet && options.length < SHEET_FROM)) {
    return (
      <Select<string>
        value={value}
        onValueChange={(next) => next !== null && onValueChange(next)}
      >
        <SelectTrigger size={size} aria-label={label} className={className}>
          <SelectValue placeholder={placeholder}>
            {() => current?.label ?? placeholder}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
              disabled={option.disabled}
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        data-size={size}
        data-placeholder={current ? undefined : ""}
        data-popup-open={open ? "" : undefined}
        onClick={() => setOpen(true)}
        className={cn(selectTriggerClass, className)}
      >
        <span className="flex-1 truncate text-start">
          {current?.label ?? placeholder}
        </span>
        <Icon
          icon={ArrowDown01Icon}
          size={18}
          className="text-muted-foreground"
        />
      </button>
      <ResponsiveDialog open={open} onOpenChange={setOpen}>
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader title={label} />
          <ResponsiveDialogBody className="gap-0 px-2 py-2">
            <div role="radiogroup" aria-label={label} className="flex flex-col">
              {options.map((option) => {
                const selected = option.value === value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={option.disabled}
                    onClick={() => {
                      onValueChange(option.value);
                      setOpen(false);
                    }}
                    className="group/row disabled:text-faint relative flex h-11 items-center gap-2 rounded-lg px-3 text-start text-sm transition-colors duration-150 aria-checked:font-medium"
                  >
                    <Ripple />
                    <span className="flex-1 truncate">{option.label}</span>
                    <Icon
                      icon={Tick02Icon}
                      size={16}
                      className="text-brand scale-75 opacity-0 transition-[opacity,scale] duration-200 group-aria-checked/row:scale-100 group-aria-checked/row:opacity-100"
                    />
                  </button>
                );
              })}
            </div>
          </ResponsiveDialogBody>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
}
