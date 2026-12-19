import { toAsciiDigits } from "./numbers";

const LETTERS: Record<string, string> = { ي: "ی", ى: "ی", ك: "ک", ة: "ه" };

/** As the server's `normalizeSearch` (PRD §4.18): case, accents, the digit
 * set and the Arabic and Persian forms of a letter don't matter. */
export const normalizeSearch = (text: string) =>
  toAsciiDigits(
    text
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[يىكة]/g, (c) => LETTERS[c]!),
  )
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
