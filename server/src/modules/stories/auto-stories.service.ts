// The story generator (owner, 2026-12-29): stories last 24 hours and the demo
// stores are nobody's, so every 36 hours a few stores post drawn stories about
// their own products, in turns of style. The `generate-stories` job runs one
// batch and schedules the next; the admin sweep and a demo reset start the
// chain again if it was lost.
import mongoose, { trusted, Types } from "mongoose";

import { RUNTIME_COLLECTIONS } from "../../db/collections.js";
import { jobs, onJob } from "../../lib/drivers/jobs.js";
import { isDuplicateKeyError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { cardOffers } from "../catalog/product-card.service.js";
import { Offer, withAvailable } from "../catalog/offer.model.js";
import { Product } from "../catalog/product.model.js";
import { Store } from "../stores/store.model.js";
import {
  Story,
  STORY_HOURS,
  type StoryFields,
  type StoryStyle,
} from "./story.model.js";
import { scheduleExpiry } from "./story.service.js";

export const BATCH_MS = 36 * 60 * 60 * 1000;
const STORES_PER_BATCH = 6;
const MAX_PER_STORE = 3;
/** Posted over the last 3 hours, so the row's ages differ. */
const SPREAD_MS = 3 * 60 * 60 * 1000;
const DAY_MS = STORY_HOURS * 60 * 60 * 1000;

const batches = () =>
  mongoose.connection.collection<{ _id: number; at: Date }>(
    RUNTIME_COLLECTIONS.storyBatches,
  );

const slotOf = (now: number) => Math.floor(now / BATCH_MS);

/** Claims this 36-hour slot; only one caller ever wins it. */
async function claim(slot: number): Promise<boolean> {
  try {
    await batches().insertOne({ _id: slot, at: new Date() });
    return true;
  } catch (err) {
    if (isDuplicateKeyError(err)) return false;
    throw err;
  }
}

/** The next run, at the start of the next slot. */
async function scheduleNext(now: number): Promise<void> {
  const next = (slotOf(now) + 1) * BATCH_MS;
  await jobs()
    .publish("generate-stories", {}, Math.ceil((next - now) / 1000) + 60)
    .catch((err: unknown) =>
      logger.warn({ err }, "generate-stories not scheduled"),
    );
}

type Traits = { onSale: boolean; few: boolean; rated: boolean; fresh: boolean };

/** A style the product can carry: a sale for "deal", 3 or fewer left for
 * "few", a good rating for "pick", a new product for "fresh". */
export function styleFor(p: Traits, r: number): StoryStyle {
  const fits: StoryStyle[] = ["spotlight"];
  if (p.onSale) fits.push("deal", "deal");
  if (p.few) fits.push("few");
  if (p.rated) fits.push("pick");
  if (p.fresh) fits.push("fresh");
  return fits[Math.floor(r * fits.length)]!;
}

const shuffle = <T>(list: T[], random: () => number) =>
  list
    .map((x) => [random(), x] as const)
    .sort((a, b) => a[0] - b[0])
    .map(([, x]) => x);

/** Writes one batch of stories. Returns how many. */
export async function writeBatch(
  now = Date.now(),
  random = Math.random,
): Promise<number> {
  const stores = shuffle(
    await Store.find({ status: "active" }).select("_id").lean(),
    random,
  );
  const docs: Pick<
    StoryFields,
    | "_id"
    | "storeId"
    | "kind"
    | "media"
    | "productIds"
    | "style"
    | "auto"
    | "createdAt"
    | "expiresAt"
  >[] = [];
  let posted = 0;
  for (const store of stores) {
    if (posted >= STORES_PER_BATCH) break;
    const productIds = await Offer.distinct("productId", {
      storeId: store._id,
      status: "active",
      ...withAvailable(),
    });
    const products = await Product.find({
      _id: trusted({ $in: productIds }),
      status: "approved",
      "images.0": trusted({ $exists: true }),
    })
      .select({ images: { $slice: 1 }, stats: 1, createdAt: 1 })
      .lean();
    if (!products.length) continue;
    const chosen = shuffle(products, random).slice(
      0,
      1 + Math.floor(random() * MAX_PER_STORE),
    );
    const offers = await cardOffers(
      chosen.map((p) => p._id),
      store._id,
    );
    chosen.forEach((p, i) => {
      const offer = offers[i]!;
      const at = now - Math.floor(random() * SPREAD_MS) - i;
      docs.push({
        _id: new Types.ObjectId(),
        storeId: store._id,
        kind: "image",
        media: p.images[0]!.url,
        productIds: [p._id],
        style: styleFor(
          {
            onSale: offer.oldPrice !== null,
            few: offer.stock > 0 && offer.stock <= 3,
            rated: p.stats.ratingCount >= 3 && p.stats.ratingAvg >= 4.5,
            fresh: now - p.createdAt.getTime() < 30 * DAY_MS,
          },
          random(),
        ),
        auto: true,
        createdAt: new Date(at),
        expiresAt: new Date(at + DAY_MS),
      });
    });
    posted++;
  }
  if (!docs.length) return 0;
  await Story.insertMany(docs);
  await scheduleExpiry(docs);
  return docs.length;
}

/** The `generate-stories` job: one batch per slot, however often it runs;
 * only the run that wrote it schedules the next, so there is one chain. */
export async function generateStories(now = Date.now()): Promise<void> {
  if (!(await claim(slotOf(now)))) return;
  const made = await writeBatch(now);
  logger.info({ stories: made }, "stories generated");
  await scheduleNext(now);
}

/** The sweep, a demo reset and a local start: generate if this slot has no
 * batch yet; a local server's timer died with its last process, so it sets
 * the next one again. */
export async function resumeStoryGenerator(local = false): Promise<void> {
  const now = Date.now();
  if (await batches().findOne({ _id: slotOf(now) })) {
    if (local) await scheduleNext(now);
    return;
  }
  await generateStories(now);
}

onJob("generate-stories", () => generateStories());
