import type { Locale } from "~/i18n/routing";
import { normalizeSearch } from "~/lib/normalize-search";

// What people say around a product's name. Every word left has to match
// (PRD §4.18), so dropping one too many only finds more. Longer phrases first.
const FILLERS: Record<Locale, string[]> = {
  en: [
    "i am looking for",
    "i m looking for",
    "looking for",
    "i would like",
    "i d like",
    "i want",
    "i need",
    "can you",
    "could you",
    "search for",
    "show me",
    "find me",
    "get me",
    "to buy",
    "search",
    "find",
    "buy",
    "please",
    "hello",
    "hi",
    "hey",
    "some",
    "a",
    "an",
    "the",
  ],
  fa: [
    "دنبال",
    "می گردم",
    "میگردم",
    "می گردیم",
    "می خواهم",
    "میخواهم",
    "می خوام",
    "میخوام",
    "می خواستم",
    "میخواستم",
    "لازم دارم",
    "نیاز دارم",
    "جستجو کن",
    "جست و جو کن",
    "سرچ کن",
    "پیدا کن",
    "نشان بده",
    "نشون بده",
    "بخرم",
    "بخریم",
    "برای من",
    "برام",
    "به من",
    "بهم",
    "لطفا",
    "سلام",
    "من",
    "یک",
    "یه",
    "را",
    "رو",
    "هستم",
  ],
  ar: [
    "ابحث لی عن",
    "ابحث عن",
    "ابحث",
    "ارید ان اشتری",
    "ارید شراء",
    "ارید",
    "اشتری",
    "احتاج الی",
    "احتاج",
    "ابغی",
    "ابی",
    "بدی",
    "عاوز",
    "عایز",
    "اعطنی",
    "ارنی",
    "من فضلک",
    "لو سمحت",
    "مرحبا",
    "السلام علیکم",
    "انا",
  ],
  // No voice search in Kurdish yet.
  ckb: [],
};

/** "I want an iPhone, please" → "iphone"; as heard if nothing is left. */
export function stripFillers(heard: string, locale: Locale): string {
  // Each word has its own two spaces, so neighbours can both go.
  const spaced = (text: string) =>
    ` ${normalizeSearch(text).replaceAll(" ", "  ")} `;
  const left = FILLERS[locale].reduce(
    (text, filler) => text.replaceAll(spaced(filler), ""),
    spaced(heard),
  );
  return left.replace(/ +/g, " ").trim() || heard.trim();
}
