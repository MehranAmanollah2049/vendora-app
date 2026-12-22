// Reviews, questions and answers in the reader's language (PRD §4.15): each
// post is translated into every locale after it is saved; until then, or if
// that fails, everyone reads it as written.
import { getEnv } from "../../config/env.js";
import type { Types } from "mongoose";

import { reasonOf } from "../../lib/drivers/gemini.js";
import { realtime } from "../../lib/drivers/realtime.js";
import { translator } from "../../lib/drivers/translate.js";
import { LOCALES, type Locale } from "../../lib/locale.js";
import { logger } from "../../lib/logger.js";
import { Answer } from "../questions/answer.model.js";
import { userChannel } from "../realtime/realtime.service.js";
import { Question } from "../questions/question.model.js";
import { Review } from "./review.model.js";

/** What a person writes in a post: one text or a list of them. */
type Written = Record<string, string | string[]>;

/** Stored on each post beside the text as written. */
export type PostTranslations<W extends Written> = {
  /** The language it was written in, once translated. */
  lang?: string;
  /** The text in each locale but `lang`. */
  translations?: Partial<Record<Locale, W>>;
};

/** What the API sends: the text in the page's language, and the text as
 * written when that differs. */
export type InLocale<W extends Written> = W & {
  original: (W & { lang: string }) | null;
};

/** `written` in `locale`, if there is a translation into it. */
export function inLocale<W extends Written>(
  written: W,
  { lang, translations }: PostTranslations<W>,
  locale: Locale,
): InLocale<W> {
  const translated = translations?.[locale];
  if (!lang || lang === locale || !translated) {
    return { ...written, original: null };
  }
  return { ...written, ...translated, original: { ...written, lang } };
}

/** The fields of each kind of post a person writes. */
const POSTS = {
  review: { model: Review, fields: ["title", "body", "pros", "cons"] },
  question: { model: Question, fields: ["body"] },
  answer: { model: Answer, fields: ["body"] },
} as const;

/** Translates a post as it is now. A post edited meanwhile keeps none: its
 * own edit translates it again. A failure leaves it as written.
 * shortcut: a failed one is not tried again until it is edited; retry through
 * the job driver once there is QStash (11). */
export async function translatePost(
  kind: keyof typeof POSTS,
  id: Types.ObjectId,
): Promise<void> {
  // The fake driver would show "[fa] …" as a translation; without Gemini a
  // post reads as written, like a description (PRD §4.15.3).
  if (getEnv().TRANSLATE_DRIVER !== "gemini") return;
  const { model, fields } = POSTS[kind];
  // One model at a time; the three are alike where it matters here.
  const posts = model as unknown as typeof Question;
  const post = await posts.findById(id).lean();
  if (!post) return;
  const text = post as unknown as Written;
  const written = Object.fromEntries(fields.map((f) => [f, text[f]!]));
  const texts = fields.flatMap((f) => written[f]!);
  try {
    const { lang, texts: out } = await translator().translateAll(texts);
    const translations = Object.fromEntries(
      LOCALES.filter((l) => l !== lang).map((l) => {
        let at = 0;
        const take = (n: number) => out[l].slice(at, (at += n));
        return [
          l,
          Object.fromEntries(
            fields.map((f) => {
              const text = written[f]!;
              return [f, Array.isArray(text) ? take(text.length) : take(1)[0]];
            }),
          ),
        ];
      }),
    );
    const { matchedCount } = await posts.updateOne(
      { _id: id, ...written },
      { $set: { lang, translations } },
      { timestamps: false },
    );
    // Its author's pages show "Translated" without a reload (PRD §8.1).
    if (matchedCount) {
      await realtime().publish(
        userChannel(post.userId),
        kind === "review" ? "review.updated" : "qa.updated",
        { id: id.toHexString() },
      );
    }
  } catch (error) {
    logger.warn({ kind, reason: reasonOf(error) }, "post translation failed");
  }
}
