// Words people say that aren't in any product's text (PRD §4.18), known here
// so they don't have to wait for Gemini.
import { normalizeSearch } from "../../lib/search.js";

/** From two on, in English, Persian, Arabic and Kurdish. */
const NUMBERS = [
  "two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty",
  "دو سه چهار پنج شش هفت هشت نه ده یازده دوازده سیزده چهارده پانزده شانزده هفده هجده نوزده بیست",
  "اثنان ثلاثة أربعة خمسة ستة سبعة ثمانية تسعة عشرة",
  "دوو سێ چوار پێنج شەش حەوت هەشت نۆ دە یازدە دوازدە سیازدە چواردە پازدە شازدە حەڤدە هەژدە نۆزدە بیست",
];

/** The shop's word, then what else it is called. */
const ALSO_CALLED = [
  "watch ساعت ساعة کاتژمێر",
  "phones smartphone mobile تلفن جوال هاتف تەلەفۆن",
  "headphones earphones earbuds headset هندزفری هدست ایرفون سماعة",
  "shoes sneakers trainers کتانی کتونی حذاء جزمة",
  "laptops notebook",
  "tvs television telly تلفاز",
  "clothing clothes لباس",
];

export const SPOKEN = new Map<string, string>([
  ...NUMBERS.flatMap((words) =>
    words
      .split(" ")
      .map((word, i): [string, string] => [normalizeSearch(word), `${i + 2}`]),
  ),
  ...ALSO_CALLED.flatMap((row) => {
    const [own, ...others] = row.split(" ");
    return others.map((word): [string, string] => [
      normalizeSearch(word),
      own!,
    ]);
  }),
]);
