// The four UI locales (PRD §4.20) on the server: emails and other text the
// server writes.
import type { Request } from "express";

export const LOCALES = ["en", "fa", "ar", "ckb"] as const;
export type Locale = (typeof LOCALES)[number];

export function isRtl(locale: Locale): boolean {
  return locale !== "en";
}

/** The locale of the page that sent the request (`Accept-Language`, PRD
 * §7.1); English when it asks for none of ours. */
export function requestLocale(req: Request): Locale {
  return (req.acceptsLanguages(...LOCALES) || "en") as Locale;
}

/** ASCII digits → Persian in every RTL locale (owner rule, PRD §13.3). */
export function localizeDigits(text: string, locale: Locale): string {
  if (!isRtl(locale)) return text;
  return text.replace(/\d/g, (d) => String.fromCharCode(0x06f0 + Number(d)));
}
