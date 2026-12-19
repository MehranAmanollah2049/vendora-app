// The cities a Guest can pick in "Deliver to" (PRD §12.1), most likely first:
// the picker shows the first 6 until someone searches.
import type { Locale } from "../../lib/locale.js";

const city = (
  id: string,
  /** ISO 3166-1 alpha-2. */
  country: string,
  en: string,
  fa: string,
  ar: string,
  ckb: string,
): { id: string; country: string; name: Record<Locale, string> } => ({
  id,
  country,
  name: { en, fa, ar, ckb },
});

export const CITIES = [
  city("erbil", "IQ", "Erbil", "اربیل", "أربيل", "هەولێر"),
  city(
    "sulaymaniyah",
    "IQ",
    "Sulaymaniyah",
    "سلیمانیه",
    "السليمانية",
    "سلێمانی",
  ),
  city("duhok", "IQ", "Duhok", "دهوک", "دهوك", "دهۆک"),
  city("baghdad", "IQ", "Baghdad", "بغداد", "بغداد", "بەغدا"),
  city("tehran", "IR", "Tehran", "تهران", "طهران", "تاران"),
  city("dubai", "AE", "Dubai", "دبی", "دبي", "دوبەی"),
  city("halabja", "IQ", "Halabja", "حلبچه", "حلبجة", "هەڵەبجە"),
  city("kirkuk", "IQ", "Kirkuk", "کرکوک", "كركوك", "کەرکووک"),
  city("mosul", "IQ", "Mosul", "موصل", "الموصل", "مووسڵ"),
  city("basra", "IQ", "Basra", "بصره", "البصرة", "بەسرە"),
  city("najaf", "IQ", "Najaf", "نجف", "النجف", "نەجەف"),
  city("karbala", "IQ", "Karbala", "کربلا", "كربلاء", "کەربەلا"),
  city("mashhad", "IR", "Mashhad", "مشهد", "مشهد", "مەشهەد"),
  city("isfahan", "IR", "Isfahan", "اصفهان", "أصفهان", "ئیسفەهان"),
  city("shiraz", "IR", "Shiraz", "شیراز", "شيراز", "شیراز"),
  city("tabriz", "IR", "Tabriz", "تبریز", "تبريز", "تەورێز"),
  city("sanandaj", "IR", "Sanandaj", "سنندج", "سنندج", "سنە"),
  city("abu-dhabi", "AE", "Abu Dhabi", "ابوظبی", "أبوظبي", "ئەبوزەبی"),
  city("istanbul", "TR", "Istanbul", "استانبول", "إسطنبول", "ئەستەنبوڵ"),
  city("ankara", "TR", "Ankara", "آنکارا", "أنقرة", "ئەنقەرە"),
  city("amman", "JO", "Amman", "امان", "عمّان", "عەممان"),
  city("beirut", "LB", "Beirut", "بیروت", "بيروت", "بەیرووت"),
  city("riyadh", "SA", "Riyadh", "ریاض", "الرياض", "ڕیاز"),
  city("doha", "QA", "Doha", "دوحه", "الدوحة", "دەوحە"),
  city("cairo", "EG", "Cairo", "قاهره", "القاهرة", "قاهیرە"),
  city("london", "GB", "London", "لندن", "لندن", "لەندەن"),
  city("berlin", "DE", "Berlin", "برلین", "برلين", "بەرلین"),
  city("stockholm", "SE", "Stockholm", "استکهلم", "ستوكهولم", "ستۆکهۆڵم"),
  city("new-york", "US", "New York", "نیویورک", "نيويورك", "نیویۆرک"),
  city("austin", "US", "Austin", "آستین", "أوستن", "ئۆستن"),
];
