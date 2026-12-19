"use client";

import { Globe02Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { useState } from "react";

import { usePathname, useRouter } from "~/i18n/navigation";
import { routing, type Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";

import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
} from "./responsive-dialog";

/** Each language by its own name (PRD §4.20), never translated. */
const LANGUAGES: Record<Locale, { name: string; code: string }> = {
  en: { name: "English", code: "EN" },
  fa: { name: "فارسی", code: "FA" },
  ar: { name: "العربية", code: "AR" },
  ckb: { name: "کوردی", code: "KU" },
};

/**
 * Switches the language, keeping the path and query: a small menu on desktop
 * (`menu`), a bottom sheet on phones (`sheet`).
 * shortcut: no flags yet, task 2A.2 adds the flag images (PRD §4.20).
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
      className="group/row hover:bg-muted focus-visible:ring-ring flex h-10 w-full items-center gap-2 rounded-lg px-3 text-start text-sm transition-colors duration-200 outline-none focus-visible:ring-2 max-sm:h-12 max-sm:text-base"
    >
      <span className="flex-1">{LANGUAGES[value].name}</span>
      <Icon
        icon={Tick02Icon}
        size={18}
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
      <PopoverContent align="end" className="w-44 gap-0">
        {list}
      </PopoverContent>
    </Popover>
  );
}
