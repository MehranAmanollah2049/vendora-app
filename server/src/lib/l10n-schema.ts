import { Schema } from "mongoose";

import type { L10n } from "./locale.js";

/** Localized text in a model (PRD §7.1): English is always there. */
export const l10nSchema = new Schema<L10n>(
  {
    en: { type: String, required: true },
    fa: String,
    ar: String,
    ckb: String,
  },
  { _id: false },
);
