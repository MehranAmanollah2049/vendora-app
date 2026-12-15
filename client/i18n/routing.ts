import { defineRouting } from "next-intl/routing";

// `/` is English; the others get a prefix: /fa, /ar, /ckb (PRD §10).
export const routing = defineRouting({
  locales: ["en", "fa", "ar", "ckb"],
  defaultLocale: "en",
  localePrefix: "as-needed",
});

export type Locale = (typeof routing.locales)[number];

const RTL: readonly Locale[] = ["fa", "ar", "ckb"];

export function dirOf(locale: Locale): "rtl" | "ltr" {
  return RTL.includes(locale) ? "rtl" : "ltr";
}

/** A path in `locale`: "/login" → "/fa/login"; English has no prefix. */
export function localePath(locale: Locale, path: string): string {
  return locale === routing.defaultLocale ? path : `/${locale}${path}`;
}
