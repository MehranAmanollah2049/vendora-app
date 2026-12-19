"use client";

import { Search01Icon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import Form from "next/form";
import type { ReactNode } from "react";

import { localePath, type Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Icon } from "~/ui/icon";

/** The grey search field of the header and the phone home bar. Enter opens
 * the results; the suggestions panel comes with search (task 4C). */
export function SearchForm({
  hint,
  className,
  children,
}: {
  /** Instead of "Search in Vendora". */
  hint?: string;
  className?: string;
  /** After the input, e.g. a submit button. */
  children?: ReactNode;
}) {
  const t = useT("shell");
  const locale = useLocale() as Locale;
  return (
    <Form
      role="search"
      action={localePath(locale, "/products")}
      className={cn(
        "bg-muted focus-within:ring-ring flex items-center transition-shadow duration-200 focus-within:ring-2",
        className,
      )}
    >
      <Icon icon={Search01Icon} size={18} className="text-faint" />
      <input
        type="search"
        name="q"
        required
        autoComplete="off"
        aria-label={t("search")}
        placeholder={hint ?? t("searchHint")}
        className="placeholder:text-muted-foreground h-full min-w-0 flex-1 bg-transparent outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {children}
    </Form>
  );
}
