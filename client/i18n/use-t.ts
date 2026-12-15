import { useLocale, useTranslations } from "next-intl";

import { localizeDigits } from "~/lib/numbers";

import type { Locale } from "./routing";

/**
 * next-intl's `useTranslations`, but every digit it prints is Persian in RTL
 * locales. next-intl prints `{count}` as ASCII and plural `#` in the bare
 * locale's digits (Latin for ar, Arabic-Indic for ckb), so the plain
 * `useTranslations` is banned outside i18n/ (eslint.config.mjs).
 */
export function useT(...args: Parameters<typeof useTranslations>) {
  const t = useTranslations(...args);
  const locale = useLocale() as Locale;
  return withPersianDigits(t, locale);
}

/** Wraps `t` itself; `t.rich`, `t.markup`, `t.raw` and `t.has` stay as is. */
export function withPersianDigits<T extends (...args: never[]) => string>(
  t: T,
  locale: Locale,
): T {
  const wrapped = (...args: Parameters<T>) =>
    localizeDigits(t(...args), locale);
  return Object.assign(wrapped, t) as T;
}
