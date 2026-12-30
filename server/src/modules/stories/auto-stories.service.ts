// The story generator (owner, 2026-12-30): the demo stores are nobody's, so
// every 36 hours it posts a new batch, 1–3 drawn stories for each active
// store about its own products, captioned in the seed's words, and deletes
// the batch before (a highlight keeps its stories, out of the row). "Reset
// demo data" and `db:seed:demo` start a batch at once: the seed itself has
// no live stories, only the older ones its highlights keep.
import mongoose, { trusted } from "mongoose";

import { RUNTIME_COLLECTIONS } from "../../db/collections.js";
import { onJob } from "../../lib/drivers/jobs.js";
import { oid, prng, SEED } from "../../../seed/ids.js";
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
import { STYLE_CAPTIONS } from "./story-captions.js";
import { Highlight } from "./story-social.model.js";
import { removeStory, scheduleExpiry, sweepStories } from "./story.service.js";

const HOUR_MS = 60 * 60 * 1000;
export const BATCH_MS = 36 * HOUR_MS;
/** Posted over the last 3 hours, so the row's ages differ. */
const SPREAD_MS = 3 * HOUR_MS;
const DAY_MS = STORY_HOURS * HOUR_MS;

const batches = () =>
  mongoose.connection.collection<{ _id: number; at: Date }>(
    RUNTIME_COLLECTIONS.storyBatches,
  );

/** Claims the next batch once the last is 36 hours old (an hour early is
 * fine: the 12-hourly tick may run a little early); only one caller wins. */
async function claim(now: number): Promise<number | null> {
  const last = await batches().find().sort({ _id: -1 }).limit(1).next();
  if (last && now - last.at.getTime() < BATCH_MS - HOUR_MS) return null;
  const batch = (last?._id ?? 0) + 1;
  try {
    await batches().insertOne({ _id: batch, at: new Date(now) });
    return batch;
  } catch (err) {
    if (isDuplicateKeyError(err)) return null;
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

/** Writes batch number `batch` and deletes the one before. Returns how
 * many it wrote. The same batch number on the same data writes the same
 * stories with the same ids: after a demo reset (batch 1 again) the pages
 * and caches still holding the last batch 1 open its stories, not "no
 * longer available" (owner, 2026-12-30). */
export async function writeBatch(now: number, batch: number): Promise<number> {
  const random = prng(SEED + batch);
  const stores = shuffle(
    await Store.find({ status: "active" })
      .select("_id")
      .sort({ _id: 1 })
      .lean(),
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
    | "caption"
    | "auto"
    | "createdAt"
    | "expiresAt"
  >[] = [];
  for (const store of stores) {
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
      .sort({ _id: 1 })
      .lean();
    if (!products.length) continue;
    const chosen = shuffle(products, random).slice(
      0,
      1 + Math.floor(random() * 3),
    );
    const offers = await cardOffers(
      chosen.map((p) => p._id),
      store._id,
    );
    chosen.forEach((p, i) => {
      const offer = offers[i]!;
      const at = now - Math.floor(random() * SPREAD_MS) - i;
      const style = styleFor(
        {
          onSale: offer.oldPrice !== null,
          few: offer.stock > 0 && offer.stock <= 3,
          rated: p.stats.ratingCount >= 3 && p.stats.ratingAvg >= 4.5,
          fresh: now - p.createdAt.getTime() < 30 * DAY_MS,
        },
        random(),
      );
      const captions = STYLE_CAPTIONS[style];
      docs.push({
        _id: oid(`story:auto:${batch}:${String(store._id)}:${i}`),
        storeId: store._id,
        kind: "image",
        media: p.images[0]!.url,
        productIds: [p._id],
        style,
        // As in the seed: most say something.
        ...(random() < 0.7 && {
          caption: captions[Math.floor(random() * captions.length)]!,
        }),
        auto: true,
        createdAt: new Date(at),
        // Until the next batch deletes it, a missed tick later at the latest.
        expiresAt: new Date(now + BATCH_MS + STORIES_TICK_MS),
      });
    });
  }
  if (docs.length) {
    await Story.insertMany(docs);
    await scheduleExpiry(docs);
  }
  // The new batch is up first, so the row is never empty in between.
  const before = await Story.find({
    auto: true,
    _id: trusted({ $nin: docs.map((d) => d._id) }),
  })
    .select("_id media")
    .lean();
  const kept = new Set(
    (
      await Highlight.distinct("storyIds", {
        storyIds: trusted({ $in: before.map((s) => s._id) }),
      })
    ).map(String),
  );
  await Story.updateMany(
    {
      _id: trusted({
        $in: before.filter((s) => kept.has(String(s._id))).map((s) => s._id),
      }),
      expiresAt: trusted({ $gt: new Date(now) }),
    },
    { expiresAt: new Date(now) },
  );
  for (const s of before.filter((x) => !kept.has(String(x._id)))) {
    await removeStory(s);
  }
  return docs.length;
}

/** A new batch once the last is 36 hours old, or there is none (a fresh
 * database). Returns how many stories it wrote. */
export async function generateStories(now = Date.now()): Promise<number> {
  const batch = await claim(now);
  if (batch === null) return 0;
  const made = await writeBatch(now, batch);
  logger.info({ stories: made }, "stories generated");
  return made;
}

/** Every 12 hours (PRD §8.2, `SCHEDULES`): QStash's schedule calls the `stories-tick` job on
 * the server by itself, so neither visitors nor admins are needed. It writes
 * a batch when one is due, then removes what is past its time:
 * expired stories whose job was lost, and story files nobody shared. */
export const STORIES_TICK_MS = 12 * HOUR_MS;

export async function storiesTick(now = Date.now()): Promise<void> {
  await endForeverStories(now);
  await generateStories(now);
  await sweepStories();
}

/** Demo stories seeded before 2026-12-30 never ended (D28 as it was): each
 * becomes an ordinary story with the age it showed, so it ends within a day
 * and the generator's batches take over. Runs once; later ticks find none.
 * shortcut: delete it (and the `expiresAt: null` branch of `liveFilter`, and
 * `shownAt`) once production has ticked past 2027-01-01. */
export async function endForeverStories(now = Date.now()): Promise<void> {
  const forever = await Story.find({ expiresAt: null }).select("_id").lean();
  if (!forever.length) return;
  const at = new Date(now);
  await Story.updateMany(
    { _id: trusted({ $in: forever.map((s) => s._id) }) },
    [
      {
        $set: {
          createdAt: {
            $subtract: [
              at,
              { $mod: [{ $subtract: [at, "$createdAt"] }, DAY_MS] },
            ],
          },
        },
      },
      { $set: { expiresAt: { $add: ["$createdAt", DAY_MS] } } },
      { $unset: "isDemo" },
    ],
    { updatePipeline: true },
  );
  await scheduleExpiry(
    await Story.find({ _id: trusted({ $in: forever.map((s) => s._id) }) })
      .select("_id expiresAt")
      .lean(),
  );
}

onJob("stories-tick", () => storiesTick());
