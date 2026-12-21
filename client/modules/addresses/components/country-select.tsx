"use client";

import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { useState, type Ref } from "react";

import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { PHONE_QUERY, useMediaQuery } from "~/hooks/use-media-query";
import { useT } from "~/i18n/use-t";
import { normalizeSearch } from "~/lib/normalize-search";
import { cn } from "~/lib/utils";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "~/ui/command";
import { Icon } from "~/ui/icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";
import { selectTriggerClass } from "~/ui/select";

import { useCountries } from "../queries";

/** Every country, with a search: a popover, or a sheet on phones. */
export function CountrySelect({
  ref,
  id,
  value,
  onChange,
  invalid,
  errorId,
}: {
  ref?: Ref<HTMLButtonElement>;
  id: string;
  /** ISO-2; empty for none yet. */
  value: string;
  onChange: (code: string) => void;
  invalid: boolean;
  errorId: string;
}) {
  const t = useT("address");
  const phone = useMediaQuery(PHONE_QUERY) === true;
  const [open, setOpen] = useState(false);
  const countries = useCountries().data ?? [];
  const name = countries.find(({ code }) => code === value)?.name ?? value;

  const trigger = {
    ref,
    id,
    type: "button" as const,
    "aria-invalid": invalid || undefined,
    "aria-describedby": invalid ? errorId : undefined,
    "data-size": "md",
    "data-placeholder": value ? undefined : "",
    className: selectTriggerClass,
    children: (
      <>
        <span className="flex-1 truncate text-start">
          {name || t("chooseCountry")}
        </span>
        <Icon
          icon={ArrowDown01Icon}
          size={18}
          className="text-muted-foreground"
        />
      </>
    ),
  };
  const list = (
    <Command
      // Opens at the chosen one.
      defaultValue={name}
      filter={(text, search) =>
        normalizeSearch(text).includes(normalizeSearch(search)) ? 1 : 0
      }
      className={cn(phone && "h-[60dvh]")}
    >
      <CommandInput
        placeholder={t("searchCountry")}
        aria-label={t("searchCountry")}
      />
      <CommandList className={cn(phone && "max-h-none flex-1")}>
        <CommandEmpty>{t("noCountry")}</CommandEmpty>
        {countries.map((country) => (
          <CommandItem
            key={country.code}
            value={country.name}
            checked={country.code === value}
            onSelect={() => {
              onChange(country.code);
              setOpen(false);
            }}
          >
            <span className="truncate">{country.name}</span>
          </CommandItem>
        ))}
      </CommandList>
    </Command>
  );

  if (!phone) {
    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger {...trigger} />
        <PopoverContent align="start" className="w-(--anchor-width)">
          {list}
        </PopoverContent>
      </Popover>
    );
  }
  return (
    <>
      <button
        {...trigger}
        aria-haspopup="dialog"
        data-popup-open={open ? "" : undefined}
        onClick={() => setOpen(true)}
      />
      <ResponsiveDialog open={open} onOpenChange={setOpen}>
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader title={t("country")} />
          <ResponsiveDialogBody className="px-2 py-2">
            {list}
          </ResponsiveDialogBody>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
}
