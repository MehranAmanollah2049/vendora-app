// What people searched for lately (PRD §3.23), so "Trending searches" isn't
// empty. Each finds something.
import type { Types } from "mongoose";

import type { SeedContext } from "../context.js";
import { DAY, oid } from "../ids.js";

/** Normalized, the most searched first. */
const TERMS = [
  "airpods pro",
  "galaxy s26",
  "running shoes",
  "iphone 18",
  "apple watch",
  "atomic habits",
];

export type SearchTermDoc = {
  _id: Types.ObjectId;
  term: string;
  count: number;
  lastAt: Date;
};

export function buildSearchTerms(ctx: SeedContext): SearchTermDoc[] {
  return TERMS.map((term, i) => ({
    _id: oid(`search:${term}`),
    term,
    count: 60 - i * 8,
    lastAt: new Date(ctx.now.getTime() - (i / TERMS.length) * DAY),
  }));
}
