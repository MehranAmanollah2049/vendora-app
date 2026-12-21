// A product description nobody translated (PRD §4.15.3) is translated the
// first time its page is opened in another language than English.
import type { Types } from "mongoose";

import { getEnv } from "../../config/env.js";
import { afterResponse } from "../../lib/after-response.js";
import { reasonOf } from "../../lib/drivers/gemini.js";
import { translator } from "../../lib/drivers/translate.js";
import { LOCALES, type L10n, type Locale } from "../../lib/locale.js";
import { logger } from "../../lib/logger.js";
import { Product } from "./product.model.js";

const RETRY_MS = 600_000;
/** When each product was last asked for: a page opened often asks once, and a
 * failure waits before the next try.
 * shortcut: in-process, so each server asks for itself; keep it in the
 * database when there are several (13). */
const asked = new Map<string, number>();

/** Asks for the languages `description` lacks, unless `locale` has its own. */
export function translateMissing(
  id: Types.ObjectId,
  description: L10n,
  locale: Locale,
): void {
  if (description[locale] || !description.en.trim()) return;
  // The fake's "[fa] …" is for tests: never kept on a product.
  if (getEnv().TRANSLATE_DRIVER !== "gemini") return;
  const key = id.toHexString();
  if (Date.now() - (asked.get(key) ?? 0) < RETRY_MS) return;
  asked.set(key, Date.now());
  afterResponse("description translation", () =>
    translateDescription(id, description),
  );
}

async function translateDescription(id: Types.ObjectId, description: L10n) {
  try {
    const { texts } = await translator().translateAll([description.en]);
    // One by one: what a person translated meanwhile stays, and so does a
    // description that was changed.
    for (const l of LOCALES.filter((l) => !description[l])) {
      await Product.updateOne(
        {
          _id: id,
          "description.en": description.en,
          [`description.${l}`]: null,
        },
        { $set: { [`description.${l}`]: texts[l][0] } },
        { timestamps: false },
      );
    }
  } catch (error) {
    logger.warn({ reason: reasonOf(error) }, "description not translated");
  }
}
