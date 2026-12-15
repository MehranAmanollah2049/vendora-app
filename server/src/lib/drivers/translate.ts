// "Translate all" (PRD §4.20, §8.3): `TRANSLATE_DRIVER=fake` prefixes each
// text with its target locale (`[fa] …`). Gemini joins with translation.
export type Locale = "en" | "fa" | "ar" | "ckb";

export type TranslateDriver = {
  /** Translates English `texts` to `to`, keeping their order. */
  translate(texts: string[], to: Locale): Promise<string[]>;
};

const fakeDriver: TranslateDriver = {
  translate: (texts, to) => Promise.resolve(texts.map((t) => `[${to}] ${t}`)),
};

export function translator(): TranslateDriver {
  return fakeDriver;
}
