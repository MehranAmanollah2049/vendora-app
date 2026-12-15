// Fixed ids and a fixed random sequence, so every run writes the same data.
import { createHash } from "node:crypto";

import { Types } from "mongoose";

/** The same ObjectId for the same key on every run ("category:laptops"). */
export function oid(key: string): Types.ObjectId {
  return new Types.ObjectId(
    createHash("sha1").update(key).digest("hex").slice(0, 24),
  );
}

/** mulberry32: a small seeded PRNG returning numbers in [0, 1). */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SEED = 20261215;
export const DAY = 24 * 60 * 60 * 1000;

export type L10n = { en: string; fa?: string; ar?: string; ckb?: string };

/** Localized text from its four translations (en, fa, ar, ckb). */
export function t(en: string, fa: string, ar: string, ckb: string): L10n {
  return { en, fa, ar, ckb };
}
