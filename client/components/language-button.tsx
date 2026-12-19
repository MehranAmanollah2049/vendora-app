"use client";

import { Globe02Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import Image from "next/image";
import { useState } from "react";

import { usePathname, useRouter } from "~/i18n/navigation";
import { routing, type Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";

import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
} from "./responsive-dialog";

/** Each language by its own name (PRD §4.20), never translated. The flags
 * are the real images in `public/flags`, never redrawn. */
const LANGUAGES: Record<Locale, { name: string; code: string; flag: string }> =
  {
    en: { name: "English", code: "EN", flag: "us" },
    fa: { name: "فارسی", code: "FA", flag: "ir" },
    ar: { name: "العربية", code: "AR", flag: "iq" },
    ckb: { name: "کوردی", code: "KU", flag: "kurdistan" },
  };

/**
 * Switches the language, keeping the path and query: a small menu on desktop
 * (`menu`), a bottom sheet on phones (`sheet`).
 */
export function LanguageButton({ as }: { as: "menu" | "sheet" }) {
  const t = useT("common");
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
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
          router.replace(pathname + window.location.search, { locale: value });
        }
      }}
      className={cn(
        "group/row hover:bg-muted focus-visible:ring-ring flex w-full items-center rounded-lg text-start transition-colors duration-200 outline-none focus-visible:ring-2",
        as === "sheet"
          ? "h-12 gap-3 px-3 text-base"
          : "h-9 gap-2.5 px-2 text-[13px]",
      )}
    >
      <Image
        src={`/flags/${LANGUAGES[value].flag}.svg`}
        alt=""
        width={22}
        height={16}
        unoptimized
        loading="eager"
        className="h-4 w-[22px] shrink-0 rounded-[3px] object-cover shadow-[0_0_0_1px_rgb(15_16_18/.1)]"
      />
      <span className="flex-1">{LANGUAGES[value].name}</span>
      <Icon
        icon={Tick02Icon}
        size={as === "sheet" ? 18 : 16}
        className="text-brand opacity-0 group-aria-[current]/row:opacity-100"
      />
    </button>
  ));

  if (as === "sheet") {
    return (
      <>
        <Button variant="icon" aria-label={label} onClick={() => setOpen(true)}>
          <Icon icon={Globe02Icon} />
        </Button>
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
        render={
          <Button
            variant="ghost"
            aria-label={label}
            className="gap-1.5 px-2.5 text-[13px] font-semibold"
          />
        }
      >
        <Icon icon={Globe02Icon} />
        {LANGUAGES[locale].code}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-38 gap-0 p-1">
        {list}
      </PopoverContent>
    </Popover>
  );
}
