// Search text normalization (PRD §4.18): lowercase, Arabic/Persian letter
// variants unified, diacritics dropped, digits in ASCII. Used for both the
// stored `searchText` and the query, so they always match the same way.
const LETTERS: Record<string, string> = { ي: "ی", ى: "ی", ك: "ک", ة: "ه" };

export function normalizeSearch(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, "")
    .toLowerCase()
    .replace(/[يىكة]/g, (c) => LETTERS[c]!)
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (d) =>
      String(d.charCodeAt(0) & 0xf),
    )
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Every word of `text` starts a word of the normalized text it is tested on
 * (PRD §4.18). Normalized words are letters and digits only, so they are safe
 * in a RegExp. */
export const wordPatterns = (text: string): RegExp[] =>
  normalizeSearch(text)
    .split(" ")
    .filter(Boolean)
    .map((word) => new RegExp(`(^| )${word}`));

/** Unique normalized tokens of all the texts, joined by spaces. */
export function searchTextOf(texts: string[]): string {
  return [...new Set(texts.flatMap((t) => normalizeSearch(t).split(" ")))]
    .filter(Boolean)
    .join(" ");
}
