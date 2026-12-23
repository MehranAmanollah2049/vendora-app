"use client";

import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { DayPicker, type Matcher } from "react-day-picker";
import { ar, ckb } from "react-day-picker/locale";
import { DayPicker as PersianDayPicker, faIR } from "react-day-picker/persian";

import type { Locale } from "~/i18n/routing";
import { cn } from "~/lib/utils";

import { Icon } from "./icon";

/** One month at a time, restyled to the panel (PRD §14.6): 40px days, the
 * picked one black, today marked with a red dot, Hugeicons chevrons. */
const CLASSES = {
  root: "relative w-fit select-none",
  months: "flex flex-col",
  month: "flex flex-col gap-3",
  nav: "absolute inset-x-0 top-0 flex h-10 items-center justify-between",
  button_previous:
    "hover:bg-muted focus-visible:ring-ring text-foreground grid size-9 place-items-center rounded-[10px] transition-colors duration-200 outline-none focus-visible:ring-2 disabled:text-faint disabled:hover:bg-transparent",
  button_next:
    "hover:bg-muted focus-visible:ring-ring text-foreground grid size-9 place-items-center rounded-[10px] transition-colors duration-200 outline-none focus-visible:ring-2 disabled:text-faint disabled:hover:bg-transparent",
  month_caption: "flex h-10 items-center justify-center",
  caption_label: "text-[15px] font-semibold",
  month_grid: "border-collapse",
  weekdays: "flex",
  weekday:
    "text-faint flex h-8 w-10 items-center justify-center text-xs font-medium",
  week: "mt-0.5 flex",
  day: "group/day relative size-10 p-0 text-center text-sm",
  day_button:
    "hover:bg-muted focus-visible:ring-ring relative mx-auto grid size-[38px] place-items-center rounded-[10px] tabular-nums transition-colors duration-200 outline-none focus-visible:ring-2 group-data-[selected=true]/day:bg-foreground group-data-[selected=true]/day:text-background group-data-[disabled=true]/day:text-faint/60 group-data-[disabled=true]/day:cursor-default group-data-[disabled=true]/day:hover:bg-transparent group-data-[outside=true]/day:text-faint",
  today:
    "after:bg-brand after:absolute after:bottom-[5px] after:left-1/2 after:size-1 after:-translate-x-1/2 after:rounded-full data-[selected=true]:after:bg-background font-semibold",
  selected: "",
  outside: "",
  disabled: "",
  hidden: "invisible",
};

export function Calendar({
  locale,
  selected,
  onSelect,
  disabled,
  className,
}: {
  locale: Locale;
  selected: Date | undefined;
  onSelect: (day: Date) => void;
  disabled?: Matcher | Matcher[];
  className?: string;
}) {
  const rtl = locale !== "en";
  const props = {
    mode: "single" as const,
    required: true as const,
    selected,
    onSelect,
    disabled,
    defaultMonth: selected,
    showOutsideDays: true,
    fixedWeeks: true,
    dir: rtl ? "rtl" : "ltr",
    numerals: rtl ? ("arabext" as const) : undefined,
    className: cn(CLASSES.root, className),
    classNames: CLASSES,
    components: {
      Chevron: ({ orientation }: { orientation?: string }) => (
        <Icon
          icon={orientation === "left" ? ArrowLeft01Icon : ArrowRight01Icon}
          size={18}
          className="rtl:-scale-x-100"
        />
      ),
    },
  };
  // Persian pages count in the Solar Hijri calendar, as every date they show.
  if (locale === "fa") return <PersianDayPicker {...props} locale={faIR} />;
  return (
    <DayPicker
      {...props}
      locale={locale === "ar" ? ar : locale === "ckb" ? ckb : undefined}
    />
  );
}
