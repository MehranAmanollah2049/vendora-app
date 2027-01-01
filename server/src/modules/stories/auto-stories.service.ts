// The story generator (owner, 2026-12-30): the demo stores are nobody's, so
// every `storyEveryHours` (36 by default, an admin setting) it posts a new
// batch, 1–3 drawn stories for each active store about its own products,
// captioned in the seed's words, with views, likes and comments from the
// demo buyers. Its stories end 24 hours after they were posted, as a store's
// own do (owner, 2026-12-31). "Reset demo data" and `db:seed:demo` start a
// batch at once: the seed itself has no live stories, only the older ones
// its highlights keep.
import mongoose, { trusted } from "mongoose";

import { RUNTIME_COLLECTIONS } from "../../db/collections.js";
import { jobs, onJob } from "../../lib/drivers/jobs.js";
import { oid, prng, SEED } from "../../../seed/ids.js";
import { BUYERS } from "../../../seed/data/users.js";
import { isDuplicateKeyError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { readSettings } from "../settings/settings.service.js";
import { cardOffers } from "../catalog/product-card.service.js";
import { Offer, withAvailable } from "../catalog/offer.model.js";
import { Product } from "../catalog/product.model.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import {
  Story,
  STORY_HOURS,
  type StoryFields,
  type StoryStyle,
} from "./story.model.js";
import {
  STORE_REPLY,
  STORY_COMMENTS,
  STYLE_CAPTIONS,
} from "./story-captions.js";
import {
  StoryComment,
  StoryCommentLike,
  type StoryCommentFields,
  type StoryCommentLikeFields,
  StoryLike,
  type StoryLikeFields,
  StoryGuestView,
  StoryView,
  type StoryViewFields,
} from "./story-social.model.js";
import { liveFilter, scheduleExpiry, sweepStories } from "./story.service.js";
import { storiesChanged } from "./story-live.js";

const HOUR_MS = 60 * 60 * 1000;
/** Posted over the last 3 hours, so the row's ages differ. */
const SPREAD_MS = 3 * HOUR_MS;
const DAY_MS = STORY_HOURS * HOUR_MS;

/** `forced`: an admin's Run now, which the schedule doesn't count. `from`:
 * when an admin restarted the countdown; the schedule counts from it. */
const batches = () =>
  mongoose.connection.collection<{
    _id: number;
    at: Date;
    forced?: true;
    from?: Date;
  }>(RUNTIME_COLLECTIONS.storyBatches);
/** When the schedule counts the gap from. */
const startOf = (b: { at: Date; from?: Date }) => (b.from ?? b.at).getTime();
const lastBatch = (scheduledOnly: boolean) =>
  batches()
    .find(scheduledOnly ? { forced: { $ne: true } } : {})
    .sort({ _id: -1 })
    .limit(1)
    .next();

/** A tick may fire a little before the hour; a batch due then still counts. */
const EARLY_MS = 5 * 60 * 1000;

/** Claims the next batch once the last is `everyMs` old (a few minutes early is
 * fine: the hourly tick may run a little early), or at once when `force`d;
 * only one caller wins. */
async function claim(
  now: number,
  everyMs: number,
  force: boolean,
): Promise<number | null> {
  const scheduled = await lastBatch(true);
  if (!force && scheduled && now - startOf(scheduled) < everyMs - EARLY_MS) {
    return null;
  }
  const last = await lastBatch(false);
  const batch = (last?._id ?? 0) + 1;
  try {
    await batches().insertOne({
      _id: batch,
      at: new Date(now),
      ...(force && { forced: true as const }),
    });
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

/** Writes batch number `batch`; the batches before end by themselves.
 * Returns how many it wrote. The same batch number on the same data writes the same
 * stories with the same ids: after a demo reset (batch 1 again) the pages
 * and caches still holding the last batch 1 open its stories, not "no
 * longer available" (owner, 2026-12-30). */
export async function writeBatch(now: number, batch: number): Promise<number> {
  const random = prng(SEED + batch);
  const stores = shuffle(
    await Store.find({ status: "active" })
      .select("_id ownerId")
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
    | "likeCount"
    | "commentCount"
    | "viewCount"
    | "createdAt"
    | "expiresAt"
  >[] = [];
  const views: Omit<StoryViewFields, "_id">[] = [];
  const likes: Omit<StoryLikeFields, "_id">[] = [];
  const comments: StoryCommentFields[] = [];
  const commentLikes: Omit<StoryCommentLikeFields, "_id">[] = [];
  // Only the seed's buyers, never a real account (owner, 2026-12-30).
  const buyers = await User.find({
    _id: trusted({ $in: BUYERS.map(([, email]) => oid(`user:${email}`)) }),
    status: "active",
  })
    .select("_id")
    .sort({ _id: 1 })
    .lean();
  /** A moment between `from` and now. */
  const after = (from: number) => new Date(from + random() * (now - from));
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
    // After the store's newest live story, so a new batch plays last and a
    // ring opens on it (owner, 2026-12-31): no more back-dating than that.
    const newest = await Story.findOne({ storeId: store._id, ...liveFilter() })
      .sort({ createdAt: -1 })
      .select("createdAt")
      .lean();
    const spread = Math.max(
      0,
      Math.min(
        SPREAD_MS,
        newest ? now - newest.createdAt.getTime() - 1 : SPREAD_MS,
      ) - chosen.length,
    );
    chosen.forEach((p, i) => {
      const offer = offers[i]!;
      const at = now - i - Math.floor(random() * spread);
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
      const _id = oid(`story:auto:${batch}:${String(store._id)}:${i}`);
      // As real people do: about 6 in 10 buyers watch it; only those who
      // watched like it (about 4 in 10 of them), comment (on about half the
      // stories, 1–3 comments) or like a comment, each after their view.
      const seen = new Map(
        buyers
          .filter(() => random() < 0.6)
          .map((u) => [String(u._id), { u, at: after(at) }]),
      );
      const viewers = [...seen.values()];
      for (const v of viewers) {
        views.push({ storyId: _id, userId: v.u._id, at: v.at, drawn: true });
      }
      const likers = viewers.filter(() => random() < 0.4);
      for (const v of likers) {
        likes.push({
          storyId: _id,
          userId: v.u._id,
          createdAt: after(v.at.getTime()),
        });
      }
      const said: StoryCommentFields[] = [];
      if (viewers.length && random() < 0.5) {
        const count = 1 + Math.floor(random() * 3);
        for (let k = 0; k < count; k++) {
          const v = viewers[Math.floor(random() * viewers.length)]!;
          said.push({
            _id: oid(`story-comment:${String(_id)}:${k}`),
            storyId: _id,
            userId: v.u._id,
            body: STORY_COMMENTS[Math.floor(random() * STORY_COMMENTS.length)]!,
            createdAt: after(v.at.getTime()),
            deletedAt: null,
            likeCount: 0,
          });
        }
        if (store.ownerId && random() < 0.5) {
          said.push({
            _id: oid(`story-comment:${String(_id)}:reply`),
            storyId: _id,
            userId: store.ownerId,
            body: STORE_REPLY,
            parentId: said[0]!._id,
            createdAt: after(said[0]!.createdAt.getTime()),
            deletedAt: null,
            likeCount: 0,
          });
        }
      }
      for (const c of said) {
        for (const v of viewers) {
          if (v.u._id.equals(c.userId) || random() >= 0.2) continue;
          commentLikes.push({
            storyId: _id,
            commentId: c._id,
            voter: `user:${String(v.u._id)}`,
            createdAt: after(Math.max(c.createdAt.getTime(), v.at.getTime())),
          });
          c.likeCount++;
        }
      }
      comments.push(...said);
      docs.push({
        _id,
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
        likeCount: likers.length,
        commentCount: said.length,
        viewCount: viewers.length,
        createdAt: new Date(at),
        expiresAt: new Date(at + DAY_MS),
      });
    });
  }
  if (docs.length) {
    // Rewriting a batch (the same ids) starts its stories' social over.
    const by = { storyId: trusted({ $in: docs.map((d) => d._id) }) };
    await StoryView.deleteMany(by);
    await StoryGuestView.deleteMany(by);
    await StoryLike.deleteMany(by);
    await StoryComment.deleteMany(by);
    await StoryCommentLike.deleteMany(by);
    await Story.insertMany(docs);
    await StoryView.insertMany(views);
    await StoryLike.insertMany(likes);
    await StoryComment.insertMany(comments);
    await StoryCommentLike.insertMany(commentLikes);
    await scheduleExpiry(docs);
    storiesChanged();
  }
  return docs.length;
}

/** A new batch once the last scheduled one is `storyEveryHours` old, or
 * there is none (a fresh database); `force`: now, as an extra (`POST
 * /admin/stories/generator/run`) that leaves the schedule as it was (owner,
 * 2026-12-31). Returns how many stories it wrote. */
export async function generateStories(
  now = Date.now(),
  force = false,
): Promise<number> {
  const { storyEveryHours } = await readSettings();
  const batch = await claim(now, storyEveryHours * HOUR_MS, force);
  if (batch === null) return 0;
  const made = await writeBatch(now, batch);
  if (!force) await scheduleNextBatch();
  logger.info({ stories: made }, "stories generated");
  return made;
}

/** `GET /admin/stories/generator`: when the last batch was written, how many
 * generated stories are live, and when the next one is due. */
export async function generatorStatus(now = Date.now()): Promise<{
  lastAt: string | null;
  nextAt: string;
  live: number;
  everyHours: number;
}> {
  const last = await lastBatch(false);
  const due = await dueAt();
  const { storyEveryHours } = await readSettings();
  const live = await Story.countDocuments({
    auto: true,
    expiresAt: trusted({ $gt: new Date(now) }),
  });
  return {
    lastAt: last?.at.toISOString() ?? null,
    // Before any batch, the next tick writes one.
    nextAt: new Date(
      due ?? Math.ceil(now / STORIES_TICK_MS) * STORIES_TICK_MS,
    ).toISOString(),
    live,
    everyHours: storyEveryHours,
  };
}

/** When the next scheduled batch is due: a whole gap after the last
 * scheduled one (or its reset), `null` before any batch. */
async function dueAt(): Promise<number | null> {
  const scheduled = await lastBatch(true);
  if (!scheduled) return null;
  const { storyEveryHours } = await readSettings();
  return startOf(scheduled) + storyEveryHours * HOUR_MS;
}

/** A one-off `stories-tick` at the exact time the next batch is due, so it
 * comes then, not at the next hourly tick (owner, 2026-12-31); the hourly
 * tick stays as the fallback. Called after a batch, a reset and a new gap. */
export async function scheduleNextBatch(): Promise<void> {
  const due = await dueAt();
  if (due === null) return;
  const delay = Math.max(0, Math.ceil((due - Date.now()) / 1000));
  await jobs()
    .publish("stories-tick", {}, delay)
    .catch((err: unknown) =>
      // The hourly tick writes it instead.
      logger.warn({ err }, "stories-tick not scheduled"),
    );
}

/** `POST /admin/stories/generator/reset`: the countdown starts again now, so
 * the next scheduled batch comes a whole gap later; nothing is posted or
 * removed. Before any batch there is no countdown to restart. */
export async function resetSchedule(now = Date.now()): Promise<void> {
  const scheduled = await lastBatch(true);
  if (!scheduled) return;
  await batches().updateOne(
    { _id: scheduled._id },
    { $set: { from: new Date(now) } },
  );
  await scheduleNextBatch();
}

/** Every hour (PRD §8.2, `SCHEDULES`), so a batch comes within the hour it
 * is due (owner, 2026-12-31): QStash's schedule calls the `stories-tick` job on
 * the server by itself, so neither visitors nor admins are needed. It writes
 * a batch when one is due, then removes what is past its time:
 * expired stories whose job was lost, and story files nobody shared. */
export const STORIES_TICK_MS = HOUR_MS;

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
