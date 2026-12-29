// The story generator (owner, 2026-12-29): stories last 24 hours and the demo
// stores are nobody's, so every 36 hours a few stores post drawn stories about
// their own products, in turns of style. The `generate-stories` job runs one
// batch and schedules the next; the admin sweep and a demo reset start the
// chain again if it was lost.
import mongoose, { trusted, Types } from "mongoose";

import { RUNTIME_COLLECTIONS } from "../../db/collections.js";
import { onJob } from "../../lib/drivers/jobs.js";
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
import { scheduleExpiry, sweepStories } from "./story.service.js";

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

/** A batch for this 36-hour slot, unless it has one already. */
export async function generateStories(now = Date.now()): Promise<void> {
  if (!(await claim(slotOf(now)))) return;
  const made = await writeBatch(now);
  logger.info({ stories: made }, "stories generated");
}

/** Every 12 hours (PRD §8.2, `SCHEDULES`): QStash's schedule calls the `stories-tick` job on
 * the server by itself, so neither visitors nor admins are needed. It writes
 * the slot's batch when a new slot began, then removes what is past its time:
 * expired stories whose job was lost, and story files nobody shared. */
export const STORIES_TICK_MS = 12 * 60 * 60 * 1000;

export async function storiesTick(now = Date.now()): Promise<void> {
  await generateStories(now);
  await sweepStories();
}

onJob("stories-tick", () => storiesTick());
