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
  if (locale === routing.defaultLocale) return path;
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
}

/** The reverse: "/fa/login?x=1" → "/login?x=1"; "/fa" → "/". */
export function stripLocale(path: string): string {
  const prefix = routing.locales.find((locale) =>
    new RegExp(`^/${locale}(?=[/?#]|$)`).test(path),
  );
  if (!prefix) return path;
  const rest = path.slice(prefix.length + 1);
  return rest.startsWith("/") ? rest : `/${rest}`;
}
