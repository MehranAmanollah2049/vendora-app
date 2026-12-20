// What voice search heard → words the shop has (PRD §4.18). Speech comes back
// misspelled ("sumsung"), split ("air pods") or in the page's script («آیفون»),
// while product names are Latin: so words are compared by how they sound.

import { SPOKEN } from "./spoken-words.js";

const LETTERS: Record<string, string> = Object.fromEntries(
  [
    ["اعآ", "a"],
    ["ب", "b"],
    ["پ", "p"],
    ["تط", "t"],
    ["ثسصزذضظ", "s"],
    ["جژ", "j"],
    ["چ", "č"],
    ["حهخ", "h"],
    ["د", "d"],
    ["رڕ", "r"],
    ["ش", "š"],
    ["غگ", "g"],
    ["ف", "f"],
    ["ڤ", "v"],
    ["قک", "k"],
    ["لڵ", "l"],
    ["م", "m"],
    ["ن", "n"],
    ["وۆ", "o"],
    ["ی", "i"],
    ["ەێ", "e"],
    ["ء", ""],
  ].flatMap(([from, to]) => [...from!].map((letter) => [letter, to!])),
);

/** Roughly how a normalized word sounds, in one alphabet. */
export const soundOf = (word: string): string =>
  word
    .replace(/[^a-z0-9]/g, (letter) => LETTERS[letter] ?? letter)
    .replace(/ph/g, "f")
    .replace(/t?ch/g, "č")
    .replace(/sh/g, "š")
    .replace(/th/g, "t")
    .replace(/ck|q/g, "k")
    .replace(/c(?=[eiy])|z/g, "s")
    .replace(/c/g, "k")
    .replace(/x/g, "ks")
    .replace(/w/g, "o")
    .replace(/ey|y/g, "i")
    .replace(/(.)\1+/g, "$1")
    .replace(/(?<=..)e$/, "");

const isLatin = (word: string) => /[a-z]/.test(word);
const isVowel = (letter: string) => "aeiou".includes(letter);
/** Easily taken for each other; Arabic writes p, g and v as these. */
const ALIKE = new Set(["bp", "gk", "gj", "fv", "dt", "čš", "čj"]);

/** Vowels weigh little: accents change them and Persian leaves them out. */
function swap(a: string, b: string): number {
  if (a === b) return 0;
  if (isVowel(a) && isVowel(b)) return 0.5;
  return ALIKE.has(a < b ? a + b : b + a) ? 0.5 : 1.5;
}
const drop = (letter: string) => (isVowel(letter) ? 0.5 : 1);

/** Edit distance between two sounds. */
function distance(a: string, b: string): number {
  let above = [0];
  for (const letter of b) above.push(above.at(-1)! + drop(letter));
  for (const x of a) {
    const row = [above[0]! + drop(x)];
    for (const [j, y] of [...b].entries()) {
      row.push(
        Math.min(
          above[j]! + swap(x, y),
          above[j + 1]! + drop(x),
          row[j]! + drop(y),
        ),
      );
    }
    above = row;
  }
  return above.at(-1)!;
}

/** The most words of one guess that are looked at, and joined into one. */
const WORDS = 12;
const JOIN = 3;
const SHORTEST = 3;
/** Leaving a word out costs more than any correction. */
const LEFT_OUT = 1;
/** Per word, for a guess to count: half of them left out, or all corrected. */
const MOST = 0.5;

type Fit = { cost: number; words: string[]; whole: boolean };

export type Understood = {
  text: string;
  /** Whether every word has its place in it. */
  whole: boolean;
};

/**
 * The best guess in words that find a product, or `null` when nothing in the
 * shop is like it. `guesses` are normalized, the likeliest first; `texts` are
 * the `searchText`s of the products on offer.
 */
export function understand(
  guesses: string[],
  texts: string[],
): Understood | null {
  const products = texts.map((text) => new Set(text.split(" ")));
  const vocabulary = [...new Set(texts.flatMap((text) => text.split(" ")))].map(
    (word) => ({ word, sound: soundOf(word) }),
  );

  /** The shop's words `heard` can stand for, with what to search. */
  const matches = (heard: string) => {
    const found = new Map<string, { cost: number; as: string }>();
    for (const { word } of vocabulary) {
      // Finds it as it is (the search matches beginnings).
      // A lone letter begins too many: "i phone" is better as one word.
      if (word.startsWith(heard)) {
        const cost = heard.length === 1 && word !== heard ? 0.1 : 0;
        found.set(word, { cost, as: heard });
      }
    }
    // "18" for "eighteen": only the number itself, not what begins with it.
    // Also when some word begins like it: "four" is in "fourth".
    const meant = SPOKEN.get(heard);
    if (meant) {
      for (const { word } of vocabulary) {
        if (word === meant) found.set(word, { cost: 0.1, as: meant });
      }
    }
    const sound = soundOf(heard);
    if (found.size > 0 || /\d/.test(heard) || sound.length < SHORTEST) {
      return found;
    }
    for (const { word, sound: other } of vocabulary) {
      if (/\d/.test(word) || other.length < SHORTEST) continue;
      const limit = Math.min(sound.length, other.length) / 4;
      if (Math.abs(sound.length - other.length) > limit * 2) continue;
      const far = distance(sound, other);
      if (far > limit) continue;
      // In so few letters another vowel is another word: "sat", "set".
      const short = Math.min(sound.length, other.length) < 4;
      if (short && far > 0 && sound.length === other.length) continue;
      const cost = 0.1 + far / sound.length;
      // Rather "puma" than «پوما» for who speaks English.
      const foreign = isLatin(word) !== isLatin(heard) ? 0.14 : 0;
      found.set(word, { cost: cost + foreign, as: word });
    }
    return found;
  };
  const known = new Map<string, ReturnType<typeof matches>>();
  const matchesOf = (heard: string) => {
    const found = known.get(heard) ?? matches(heard);
    known.set(heard, found);
    return found;
  };

  let best: (Understood & { cost: number }) | undefined;
  for (const [rank, guess] of guesses.entries()) {
    const heard = guess.split(" ").filter(Boolean).slice(0, WORDS);
    // From each word on, one to three words taken as one.
    const pieces = heard.map((_, i) =>
      Array.from({ length: Math.min(JOIN, heard.length - i) }, (_, n) =>
        matchesOf(heard.slice(i, i + n + 1).join("")),
      ),
    );
    for (const product of products) {
      // The cheapest way to say the rest of the guess with its words.
      let fits: Fit[] = [{ cost: 0, words: [], whole: true }];
      for (let i = heard.length - 1; i >= 0; i--) {
        const rest = fits[0]!;
        let fit: Fit = {
          cost: rest.cost + LEFT_OUT,
          words: rest.words,
          whole: false,
        };
        for (const [n, found] of pieces[i]!.entries()) {
          const after = fits[n]!;
          for (const [word, { cost, as }] of found) {
            const total = after.cost + cost + n * 0.05;
            if (total >= fit.cost || !product.has(word)) continue;
            fit = { ...after, cost: total, words: [as, ...after.words] };
          }
        }
        fits = [fit, ...fits];
      }
      const { cost, words, whole } = fits[0]!;
      // Mostly something else: better to say so than to guess.
      if (words.length === 0 || cost > heard.length * MOST) continue;
      const total = cost + rank * 0.05;
      if (best && best.cost <= total) continue;
      best = { cost: total, text: [...new Set(words)].join(" "), whole };
    }
  }
  return best ? { text: best.text, whole: best.whole } : null;
}
