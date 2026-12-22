"use client";

import {
  ArrowRight01Icon,
  Globe02Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import Image from "next/image";
import { useState } from "react";

import { useHydrated } from "~/hooks/use-hydrated";
import { usePathname, useRouter } from "~/i18n/navigation";
import { routing, type Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";
import { Ripple } from "~/ui/ripple";

import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
} from "./responsive-dialog";

/** Each language by its own name (PRD §4.20), never translated. The flags
 * are the real images in `public/flags`, never redrawn. */
export const LANGUAGES: Record<
  Locale,
  { name: string; code: string; flag: string }
> = {
  en: { name: "English", code: "EN", flag: "us" },
  fa: { name: "فارسی", code: "FA", flag: "ir" },
  ar: { name: "العربية", code: "AR", flag: "iq" },
  ckb: { name: "کوردی", code: "KU", flag: "kurdistan" },
};

function Flag({ of, className }: { of: Locale; className?: string }) {
  return (
    <Image
      src={`/flags/${LANGUAGES[of].flag}.svg`}
      alt=""
      width={22}
      height={16}
      unoptimized
      loading="eager"
      className={cn(
        "h-4 w-[22px] shrink-0 rounded-[3px] object-cover shadow-[0_0_0_1px_rgb(15_16_18/.1)]",
        className,
      )}
    />
  );
}

/**
 * Switches the language, keeping the path and query. A small menu on desktop,
 * from a globe (`menu`) or the current flag (`header`); a bottom sheet on
 * phones, from a globe (`sheet`) or a settings row (`row`).
 */
export function LanguageButton({
  as,
  className,
  onPick,
}: {
  as: "menu" | "header" | "sheet" | "row";
  className?: string;
  /** Another language was picked, e.g. to save it on the profile. */
  onPick?: (locale: Locale) => void;
}) {
  const sheet = as === "sheet" || as === "row";
  const t = useT("common");
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const hydrated = useHydrated();
  const label = `${t("language")}: ${LANGUAGES[locale].name}`;

  const list = routing.locales.map((value) => (
    <button
      key={value}
      type="button"
      lang={value}
      aria-current={value === locale || undefined}
      onClick={() => {
        setOpen(false);
        if (value !== locale) {
          onPick?.(value);
          router.replace(pathname + window.location.search, { locale: value });
        }
      }}
      className={cn(
        "group/row hover:bg-muted focus-visible:ring-ring relative flex w-full items-center rounded-lg text-start transition-colors duration-200 outline-none focus-visible:ring-2",
        sheet ? "h-11 gap-3 px-3 text-sm" : "h-9 gap-2.5 px-2 text-[13px]",
      )}
    >
      <Ripple />
      <Flag of={value} />
      <span className="flex-1">{LANGUAGES[value].name}</span>
      <Icon
        icon={Tick02Icon}
        size={16}
        className="text-brand opacity-0 group-aria-[current]/row:opacity-100"
      />
    </button>
  ));

  if (sheet) {
    return (
      <>
        {as === "row" ? (
          <button
            type="button"
            disabled={!hydrated}
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
            className={cn(
              "bg-background hover:bg-muted focus-visible:ring-ring relative flex min-h-[50px] w-full items-center gap-3 px-3.5 text-start text-sm font-medium transition-[background-color,opacity] duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-50",
              className,
            )}
          >
            <Ripple />
            <span className="bg-foreground text-background grid size-[30px] place-items-center rounded-md">
              <Icon icon={Globe02Icon} size={18} />
            </span>
            <span className="flex-1">{t("language")}</span>
            <span className="text-faint font-normal">
              {LANGUAGES[locale].name}
            </span>
            <Icon
              icon={ArrowRight01Icon}
              size={18}
              flip
              className="text-faint"
            />
          </button>
        ) : (
          <Button
            variant="icon"
            disabled={!hydrated}
            aria-label={label}
            aria-haspopup="dialog"
            className={className}
            onClick={() => setOpen(true)}
          >
            <Icon icon={Globe02Icon} />
          </Button>
        )}
        <ResponsiveDialog open={open} onOpenChange={setOpen}>
          <ResponsiveDialogContent>
            <ResponsiveDialogHeader title={t("language")} />
            <ResponsiveDialogBody className="gap-0 px-2 py-2">
              {list}
            </ResponsiveDialogBody>
          </ResponsiveDialogContent>
        </ResponsiveDialog>
      </>
    );
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        disabled={!hydrated}
        render={
          <Button
            variant="ghost"
            aria-label={label}
            className={cn(
              "aria-expanded:bg-muted text-[13px] font-semibold data-disabled:[&>img]:opacity-50",
              as === "header"
                ? // 36px like the icon buttons' fill, 44px to the touch.
                  "h-9 gap-[5px] px-2 before:absolute before:inset-x-0 before:-inset-y-1"
                : "gap-1.5 px-2.5",
              className,
            )}
          />
        }
      >
        {as === "header" ? (
          <Flag of={locale} className="h-3.5 w-5" />
        ) : (
          <Icon icon={Globe02Icon} />
        )}
        {LANGUAGES[locale].code}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-38 gap-0 p-1">
        {list}
      </PopoverContent>
    </Popover>
  );
}
