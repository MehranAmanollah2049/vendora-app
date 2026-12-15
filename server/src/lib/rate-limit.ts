// Fixed-window rate limiting stored in MongoDB (PRD §6), so the limits
// hold across serverless instances. One document counts the hits of one key
// in one window; a TTL index deletes it once the window is over.
import { createHash } from "node:crypto";

import { model, Schema } from "mongoose";

import { RUNTIME_COLLECTIONS } from "../db/collections.js";
import { RateLimitError } from "./errors.js";

type RateLimitFields = { _id: string; count: number; expiresAt: Date };

const rateLimitSchema = new Schema<RateLimitFields>(
  {
    _id: { type: String, required: true },
    count: { type: Number, required: true },
    expiresAt: { type: Date, required: true },
  },
  { collection: RUNTIME_COLLECTIONS.rateLimits, versionKey: false },
);
rateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RateLimit = model<RateLimitFields>("RateLimit", rateLimitSchema);

export type RateLimitRule = {
  /** Names the rule in the stored key, e.g. `login:ip`. */
  name: string;
  /** Hits allowed per window. */
  limit: number;
  windowSeconds: number;
};

const DUPLICATE_KEY = 11000;

/**
 * Counts one hit of `key` against `rule` and throws `RateLimitError` once
 * the window's limit is passed. `Retry-After` is the time left in the
 * window. The key is hashed, so no IP or email is stored in clear.
 */
export async function consume(
  rule: RateLimitRule,
  key: string,
  now = new Date(),
): Promise<void> {
  const windowMs = rule.windowSeconds * 1000;
  const windowStart = Math.floor(now.getTime() / windowMs) * windowMs;
  const windowEnd = windowStart + windowMs;
  const id = `${rule.name}:${createHash("sha256").update(key).digest("hex")}:${windowStart}`;

  const increment = () =>
    RateLimit.findOneAndUpdate(
      { _id: id },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(windowEnd) } },
      { upsert: true, returnDocument: "after", lean: true },
    );

  let doc;
  try {
    doc = await increment();
  } catch (error) {
    // Two first hits can race to insert the same window; the loser retries
    // and increments the winner's document.
    if ((error as { code?: number }).code !== DUPLICATE_KEY) throw error;
    doc = await increment();
  }

  if (doc && doc.count > rule.limit) {
    throw new RateLimitError(
      Math.max(1, Math.ceil((windowEnd - now.getTime()) / 1000)),
    );
  }
}
