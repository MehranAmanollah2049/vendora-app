import { normalizeSearch } from "~/lib/normalize-search";

// Numbers in words, in English, Persian, Arabic and Kurdish, with the ways
// people really say them. `/` parts the forms of one number.
const FROM_ONE = [
  "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen",
  "یک دو سه چهار پنج شش/شیش هفت هشت نه ده یازده دوازده سیزده چهارده پانزده/پونزده شانزده/شونزده هفده/هیفده هجده/هیجده نوزده",
  "واحد/احد/احدى اثنان/اثنين/اثنا ثلاثة/ثلاث أربعة/أربع خمسة/خمس ستة/ست سبعة/سبع ثمانية/ثماني تسعة/تسع عشرة/عشر",
  "یەک دوو سێ چوار پێنج شەش حەوت/حەفت هەشت نۆ دە یازدە/یانزە دوازدە/دوانزە سیازدە/سێزدە/سیانزە چواردە پازدە/پانزە شازدە/شانزە حەڤدە/حەفدە هەژدە نۆزدە",
];
const TENS_FROM_20 = [
  "twenty thirty forty fifty sixty seventy eighty ninety",
  "بیست سی چهل پنجاه شصت هفتاد هشتاد نود",
  "عشرون/عشرين ثلاثون/ثلاثين أربعون/أربعين خمسون/خمسين ستون/ستين سبعون/سبعين ثمانون/ثمانين تسعون/تسعين",
  "بیست سی چل پەنجا شەست حەفتا هەشتا نەوەد",
];
const HUNDREDS = [
  "hundred",
  "صد دویست سیصد چهارصد پانصد/پونصد ششصد/شیشصد هفتصد هشتصد نهصد",
  "مئة/مائة/مية مئتان/مئتين/مائتان/مائتين/ميتين ثلاثمئة/ثلاثمائة أربعمئة/أربعمائة خمسمئة/خمسمائة ستمئة/ستمائة سبعمئة/سبعمائة ثمانمئة/ثمانمائة تسعمئة/تسعمائة",
  "سەد دووسەد سێسەد چوارسەد پێنجسەد شەشسەد حەوتسەد هەشتسەد نۆسەد",
];
const THOUSANDS = ["thousand", "هزار", "ألف ألفان/ألفين", "هەزار"];

const VALUES = new Map(
  (
    [
      [FROM_ONE, 1, 1],
      [TENS_FROM_20, 10, 20],
      [HUNDREDS, 100, 100],
      [THOUSANDS, 1000, 1000],
    ] as const
  ).flatMap(([rows, step, first]) =>
    rows.flatMap((row) =>
      row
        .split(" ")
        .flatMap((forms, i) =>
          forms
            .split("/")
            .map((word) => [normalizeSearch(word), first + i * step] as const),
        ),
    ),
  ),
);
const AND = new Set(["and", "و"]);
/** The ten of the Arabic teens: "eight ten". */
const TEEN = normalizeSearch("عشر");
/** On its own more often something else: "one", "a", the letter C («سی»). */
const UNSURE = new Set(
  ["one", "یک", "واحد", "احد", "یەک", "سی"].map(normalizeSearch),
);

/** `sum` with the next number word in it, or `null` when that begins a new
 * number. */
function join(sum: number, word: string, value: number, joined: boolean) {
  const below = sum % 1000;
  if (value === 1000) return sum < 1000 ? sum * 1000 : null;
  if (value === 100 && below > 0 && below < 10) return sum + below * 99;
  if (value >= 100) return below === 0 ? sum + value : null;
  const rest = sum % 100;
  if (rest === 0) return sum + value;
  if (value < 10) return rest >= 20 && rest % 10 === 0 ? sum + value : null;
  // Arabic: "five and twenty", "eight ten".
  const arabic = word === TEEN || (joined && value >= 20);
  return rest < 10 && arabic ? sum + value : null;
}

/** "iPhone eighteen" → "iPhone 18", «پانصد و دوازده» → "512". The other words
 * stay as they were heard. */
export function spokenNumbers(text: string): string {
  const words = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length;) {
    const first = normalizeSearch(words[i]!);
    let sum = VALUES.get(first);
    let end = i + 1;
    while (sum !== undefined && end < words.length) {
      let at = end;
      let word = normalizeSearch(words[at]!);
      let joined = AND.has(word);
      if (joined && ++at < words.length) word = normalizeSearch(words[at]!);
      // Arabic writes its "and" onto the word.
      if (!VALUES.has(word) && word.startsWith("و")) {
        joined = true;
        word = word.slice(1);
      }
      const value = VALUES.get(word);
      const next = value && join(sum, word, value, joined);
      if (!next) break;
      sum = next;
      end = at + 1;
    }
    if (sum === undefined || (end === i + 1 && UNSURE.has(first))) {
      out.push(words[i]!);
      end = i + 1;
    } else out.push(String(sum));
    i = end;
  }
  return out.join(" ");
}
