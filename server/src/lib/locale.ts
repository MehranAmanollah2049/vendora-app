// The four UI locales (PRD §4.20) on the server: emails and other text the
// server writes.
import type { Request } from "express";

export const LOCALES = ["en", "fa", "ar", "ckb"] as const;
export type Locale = (typeof LOCALES)[number];

/** Localized text as stored (PRD §7.1). */
export type L10n = { en: string } & Partial<Record<Locale, string>>;

/** The text in `locale`, or in English while it isn't translated. */
export function localize(text: L10n, locale: Locale): string {
  return text[locale] || text.en;
}

export function isRtl(locale: Locale): boolean {
  return locale !== "en";
}

/** The locale of the page that sent the request (`Accept-Language`, PRD
 * §7.1); English when it asks for none of ours. */
export function requestLocale(req: Request): Locale {
  return (req.acceptsLanguages(...LOCALES) || "en") as Locale;
}

/** A client path in `locale`: "/login" → "/fa/login"; English, the default,
 * has no prefix (PRD §10). */
export function localePath(locale: Locale, path: string): string {
  if (locale === "en") return path;
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
}

/** ASCII digits → Persian in every RTL locale (owner rule, PRD §13.3). */
export function localizeDigits(text: string, locale: Locale): string {
  if (!isRtl(locale)) return text;
  return text.replace(/\d/g, (d) => String.fromCharCode(0x06f0 + Number(d)));
}
