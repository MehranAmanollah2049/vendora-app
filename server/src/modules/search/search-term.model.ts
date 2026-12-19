import { model, Schema } from "mongoose";

import type { SearchTermFields } from "./search.types.js";

const TRENDING_SECONDS = 7 * 24 * 60 * 60;

// PRD §3.23. A term nobody searched for 7 days is gone, so what is left is
// what trends.
const searchTermSchema = new Schema<SearchTermFields>({
  term: { type: String, required: true, unique: true },
  count: { type: Number, required: true },
  lastAt: { type: Date, required: true },
});

searchTermSchema.index({ count: -1 });
searchTermSchema.index({ lastAt: 1 }, { expireAfterSeconds: TRENDING_SECONDS });

export const SearchTerm = model<SearchTermFields>(
  "SearchTerm",
  searchTermSchema,
);
