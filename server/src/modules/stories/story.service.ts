// Stories (PRD §4.26): the home row, a store's stories, views, Shop clicks,
// posting, deleting and expiry.
import { trusted, Types } from "mongoose";

import { API_BASE_PATH } from "../../config/api.js";
import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import { afterResponse } from "../../lib/after-response.js";
import { jobs, onJob } from "../../lib/drivers/jobs.js";
import { storage, STORED_FILE_NAME } from "../../lib/drivers/storage.js";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../lib/errors.js";
import type { Locale } from "../../lib/locale.js";
import { logger } from "../../lib/logger.js";
import { cardOffers, productCards } from "../catalog/product-card.service.js";
import { Offer } from "../catalog/offer.model.js";
import { activeStore } from "../stores/store-page.service.js";
import { Store, type StoreFields } from "../stores/store.model.js";
import {
  MAX_LIVE_STORIES,
  Story,
  STORY_HOURS,
  StoryUpload,
  type StoryFields,
} from "./story.model.js";
import {
  Highlight,
  StoryComment,
  StoryCommentLike,
  StoryLike,
  StoryGuestView,
  StoryView,
} from "./story-social.model.js";
import { sweepUploads } from "./story-upload.js";
import type {
  MyStories,
  OwnStory,
  PublicStory,
  PublicStoryRing,
  PublicStoryStore,
} from "./story.types.js";
import { storiesChanged, storyChanged } from "./story-live.js";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = STORY_HOURS * HOUR_MS;
/** A job this late was lost: the admin sweep expires it (PRD §8.2). */
const LOST_MS = 30_000;

/** Stories still in the row: not expired, or one of the never-ending demo
 * stories seeded before 2026-12-30, until the first tick ends them
 * (`endForeverStories`). */
export const liveFilter = (now = new Date()) => ({
  $or: [{ expiresAt: null }, { expiresAt: trusted({ $gt: now }) }],
});

export const storeRef = (
  s: Pick<StoreFields, "_id" | "slug" | "name" | "logo" | "isPlatform">,
): PublicStoryStore => ({
  id: s._id.toHexString(),
  slug: s.slug,
  name: s.name,
  logo: s.logo ?? null,
  isPlatform: s.isPlatform,
});

/** An old never-ending demo story shows its age within one day, so it never
 * reads "3w" until the first tick turns it into an ordinary one
 * (`endForeverStories`). */
function shownAt(
  story: Pick<StoryFields, "createdAt" | "isDemo">,
  now: number,
) {
  if (!story.isDemo) return story.createdAt;
  return new Date(now - ((now - story.createdAt.getTime()) % DAY_MS));
}

/** The public shape of stories, all of one store: their products resolved to
 * the store's own offers still in stock. */
export async function toPublicStories(
  stories: StoryFields[],
  locale: Locale,
): Promise<PublicStory[]> {
  if (!stories.length) return [];
  const storeId = stories[0]!.storeId;
  const ids = [
    ...new Map(
      stories.flatMap((s) => s.productIds).map((id) => [String(id), id]),
    ).values(),
  ];
  const cards = ids.length
    ? await productCards(await cardOffers(ids, storeId), locale, storeId)
    : [];
  const byId = new Map(
    cards.filter((c) => c.stock > 0).map((c) => [c.id, c] as const),
  );
  const now = Date.now();
  return stories.map((s) => ({
    id: s._id.toHexString(),
    kind: s.kind,
    media: s.media,
    mediaLow: s.mediaLow ?? null,
    durationMs: s.durationMs ?? null,
    caption: s.caption ?? null,
    style: s.style ?? null,
    products: s.productIds.flatMap((id) => byId.get(String(id)) ?? []),
    commentCount: s.commentCount,
    createdAt: shownAt(s, now).toISOString(),
  }));
}

const newestFirst = (a: PublicStoryRing, b: PublicStoryRing) =>
  Date.parse(b.stories.at(-1)!.createdAt) -
  Date.parse(a.stories.at(-1)!.createdAt);

/** `GET /stories`: every active store with live stories, the newest first. */
export async function storyFeed(locale: Locale): Promise<PublicStoryRing[]> {
  const stories = await Story.find(liveFilter())
    .sort({ createdAt: 1, _id: 1 })
    .lean();
  const stores = await Store.find({
    _id: trusted({ $in: [...new Set(stories.map((s) => String(s.storeId)))] }),
    status: "active",
  })
    .select("slug name logo isPlatform")
    .lean();
  const rings = await Promise.all(
    stores.map(async (store) => ({
      store: storeRef(store),
      stories: await toPublicStories(
        stories.filter((s) => s.storeId.equals(store._id)),
        locale,
      ),
    })),
  );
  return rings.sort(newestFirst);
}

/** `GET /stores/:slug/stories`: a suspended store has none. */
export async function storeStories(
  slug: string,
  locale: Locale,
): Promise<PublicStoryRing> {
  const store = await activeStore(slug);
  const stories = await Story.find({ storeId: store._id, ...liveFilter() })
    .sort({ createdAt: 1, _id: 1 })
    .lean();
  return {
    store: storeRef(store),
    stories: await toPublicStories(stories, locale),
  };
}

/** `GET /me/stories`: the newest 500 of each, enough for every live story. */
export async function myStories(userId: Types.ObjectId): Promise<MyStories> {
  const [views, likes] = await Promise.all([
    // Only the ids, straight from the { userId, at|createdAt } indexes.
    StoryView.find({ userId, drawn: trusted({ $ne: true }) })
      .sort({ at: -1 })
      .limit(500)
      .select({ storyId: 1, _id: 0 })
      .lean(),
    StoryLike.find({ userId })
      .sort({ createdAt: -1 })
      .limit(500)
      .select({ storyId: 1, _id: 0 })
      .lean(),
  ]);
  return {
    seen: views.map((v) => v.storyId.toHexString()),
    liked: likes.map((l) => l.storyId.toHexString()),
  };
}

/** `GET /seller/stories`: the store's live stories with their counts. */
export async function ownStories(
  storeId: Types.ObjectId,
  locale: Locale,
): Promise<PublicStoryRing<OwnStory>> {
  const store = await Store.findById(storeId)
    .select("slug name logo isPlatform")
    .lean();
  if (!store) throw new NotFoundError("Store not found");
  const stories = await Story.find({ storeId, ...liveFilter() })
    .sort({ createdAt: 1, _id: 1 })
    .lean();
  return {
    store: storeRef(store),
    stories: await withCounts(stories, locale),
  };
}

export async function withCounts(
  stories: StoryFields[],
  locale: Locale,
): Promise<OwnStory[]> {
  const shown = await toPublicStories(stories, locale);
  return shown.map((s, i) => ({
    ...s,
    likeCount: stories[i]!.likeCount,
    viewCount: stories[i]!.viewCount,
    clickCount: stories[i]!.clickCount,
  }));
}

/** A story anyone may still open: live, or kept in a highlight. */
export async function openStory(id: string): Promise<StoryFields> {
  const story = Types.ObjectId.isValid(id)
    ? await Story.findById(id).lean()
    : null;
  if (!story) throw new NotFoundError("Story not found");
  const live = !story.expiresAt || story.expiresAt > new Date();
  if (!live && !(await Highlight.exists({ storyIds: story._id }))) {
    throw new NotFoundError("Story not found");
  }
  if (!(await Store.exists({ _id: story.storeId, status: "active" }))) {
    throw new NotFoundError("Story not found");
  }
  return story;
}

/** `POST /stories/:id/view`: once per person. The store's own people (its
 * sellers, and admins on Vendora's, D26) are kept as seen, so their ring
 * stays grey, but not counted; `listViewers` leaves them out too. */
export async function recordView(
  user: { _id: Types.ObjectId; storeId?: Types.ObjectId | null; role: string },
  id: string,
): Promise<void> {
  const story = await openStory(id);
  const own =
    user.storeId?.equals(story.storeId) ||
    (user.role === "admin" &&
      !!(await Store.exists({ _id: story.storeId, isPlatform: true })));
  const view = { storyId: story._id, userId: user._id };
  const { upsertedCount } = await StoryView.updateOne(
    view,
    { $setOnInsert: { ...view, at: new Date() }, $unset: { drawn: "" } },
    { upsert: true },
  );
  if (upsertedCount && !own) {
    await Story.updateOne({ _id: story._id }, { $inc: { viewCount: 1 } });
    storyChanged(story._id);
  }
}

/** `POST /stories/:id/guest-view`: a guest watched it; once per browser. */
export async function recordGuestView(device: string, id: string) {
  const story = await openStory(id);
  const view = { storyId: story._id, device };
  const { upsertedCount } = await StoryGuestView.updateOne(
    view,
    { $setOnInsert: { ...view, at: new Date() } },
    { upsert: true },
  );
  if (upsertedCount) {
    await Story.updateOne({ _id: story._id }, { $inc: { viewCount: 1 } });
    storyChanged(story._id);
  }
}

/** `POST /stories/:id/click`: a Shop press. The browser sends it once per
 * story.
 * shortcut: counts browsers, not people (a cleared browser counts again);
 * key it by user or a visitor cookie if the numbers start to matter. */
export async function recordClick(id: string): Promise<void> {
  const story = await openStory(id);
  await Story.updateOne({ _id: story._id }, { $inc: { clickCount: 1 } });
}

// --- Posting (14B) ---

const MEDIA_URL = new RegExp(
  `^${API_BASE_PATH}/uploads/(${STORED_FILE_NAME.source.slice(1, -1)})$`,
);

export type NewStory = {
  media: string;
  mediaLow?: string;
  kind: StoryFields["kind"];
  durationMs?: number;
  caption?: string;
  productIds?: string[];
};

const toUrl = (key: string) => `${API_BASE_PATH}/uploads/${key}`;

/** Stories that already use any of these files, as either copy. */
const usedBy = (urls: string[]) => [
  { media: trusted({ $in: urls }) },
  { mediaLow: trusted({ $in: urls }) },
];

const bad = (index: number, field: string, message: string) =>
  new ValidationError({ [`stories.${index}.${field}`]: message });

/** `POST /seller/stories`: all of them or none. Each uses one of the store's
 * own unused uploads, of its kind. */
export async function postStories(
  storeId: Types.ObjectId,
  input: NewStory[],
  locale: Locale,
): Promise<OwnStory[]> {
  const keys = input.flatMap((s, i) => {
    const key = MEDIA_URL.exec(s.media)?.[1];
    if (!key) throw bad(i, "media", "Upload the file first");
    const video = !key.endsWith(".webp");
    if (video !== (s.kind === "video")) {
      throw bad(i, "kind", "Doesn't match the file");
    }
    if (video && !s.durationMs) {
      throw bad(i, "durationMs", "Send the video's length");
    }
    if (s.mediaLow === undefined) return [key];
    const low = MEDIA_URL.exec(s.mediaLow)?.[1];
    if (!low?.endsWith(".mp4") || !video) {
      throw bad(i, "mediaLow", "Only a video's MP4 copy");
    }
    return [key, low];
  });
  if (new Set(keys).size !== keys.length) {
    throw new ValidationError({ stories: "Each file can be shared once" });
  }
  const [owned, used, sold, live] = await Promise.all([
    StoryUpload.countDocuments({ key: trusted({ $in: keys }), storeId }),
    Story.exists({ $or: usedBy(keys.map(toUrl)) }),
    Offer.distinct("productId", {
      storeId,
      status: "active",
      productId: trusted({
        $in: input.flatMap((s) => s.productIds ?? []),
      }),
    }),
    Story.countDocuments({ storeId, ...liveFilter() }),
  ]);
  if (owned !== keys.length) {
    throw new ValidationError({ stories: "Upload the files first" });
  }
  if (used) throw new ConflictError("CONFLICT", "A file is already shared");
  const soldSet = new Set(sold.map(String));
  input.forEach((s, i) => {
    if ((s.productIds ?? []).some((p) => !soldSet.has(p))) {
      throw bad(i, "productIds", "Tag only products your store sells");
    }
  });
  if (live + input.length > MAX_LIVE_STORIES) {
    throw new ConflictError(
      "CONFLICT",
      `A store can have ${MAX_LIVE_STORIES} live stories`,
    );
  }

  const now = Date.now();
  const docs = input.map((s, i) => ({
    _id: new Types.ObjectId(),
    storeId,
    kind: s.kind,
    media: s.media,
    ...(s.mediaLow && { mediaLow: s.mediaLow }),
    ...(s.kind === "video" && { durationMs: s.durationMs }),
    ...(s.caption?.trim() && { caption: s.caption.trim() }),
    productIds: [...new Set(s.productIds ?? [])].map(
      (p) => new Types.ObjectId(p),
    ),
    // A millisecond apart, so they keep the order they were sent in.
    createdAt: new Date(now + i),
    expiresAt: new Date(now + i + DAY_MS),
  }));
  await inTransaction(async (session) => {
    await Story.insertMany(docs, { session });
    afterCommit(session, "schedule expire-story", () => scheduleExpiry(docs));
  });
  storiesChanged(storeId);
  const saved = await Story.find({
    _id: trusted({ $in: docs.map((d) => d._id) }),
  })
    .sort({ createdAt: 1 })
    .lean();
  return withCounts(saved, locale);
}

/** One `expire-story` job per story, at its `expiresAt` (PRD §8.2). */
export async function scheduleExpiry(
  stories: Pick<StoryFields, "_id" | "expiresAt">[],
): Promise<void> {
  for (const s of stories) {
    if (!s.expiresAt) continue;
    const delay = Math.max(
      0,
      Math.ceil((s.expiresAt.getTime() - Date.now()) / 1000),
    );
    await jobs()
      .publish("expire-story", { id: s._id.toHexString() }, delay)
      .catch((err: unknown) =>
        // The admin sweep expires it instead.
        logger.warn({ err, story: s._id }, "expire-story not scheduled"),
      );
  }
}

/** Removes a story with everything hanging off it. Its file goes too when the
 * story uploaded it (a drawn story's product photo stays). */
/** Deletes a story with everything on it (and its file, if it was ours). */
export async function removeStory(
  story: Pick<StoryFields, "_id" | "media" | "mediaLow" | "storeId">,
) {
  const keys = [story.media, story.mediaLow].flatMap(
    (url) => (url && MEDIA_URL.exec(url)?.[1]) || [],
  );
  await inTransaction(async (session) => {
    const by = { storyId: story._id };
    // One at a time: a transaction takes no parallel operations.
    await Story.deleteOne({ _id: story._id }, { session });
    await StoryLike.deleteMany(by, { session });
    await StoryComment.deleteMany(by, { session });
    await StoryCommentLike.deleteMany(by, { session });
    await StoryView.deleteMany(by, { session });
    await StoryGuestView.deleteMany(by, { session });
    await Highlight.updateMany(
      { storyIds: story._id },
      { $pull: { storyIds: story._id } },
      { session },
    );
    for (const key of keys) {
      const upload = await StoryUpload.findOneAndDelete(
        { key },
        { session },
      ).lean();
      if (upload) {
        afterCommit(session, "delete story media", () => storage().delete(key));
      }
    }
  });
  storiesChanged(story.storeId);
}

/** `DELETE /seller/stories/:id`: for good, so no Undo. */
export async function deleteStory(
  storeId: Types.ObjectId,
  id: string,
): Promise<void> {
  const story = Types.ObjectId.isValid(id)
    ? await Story.findOne({ _id: id, storeId }).lean()
    : null;
  if (!story) throw new NotFoundError("Story not found");
  await removeStory(story);
}

/** `PATCH /seller/stories/:id`: its caption and products, on any story still
 * live, as the row counts it (a demo one has no end, D28), drawn ones too
 * (owner, 2026-12-30). The media stays: a new file is a new story. */
export async function editStory(
  storeId: Types.ObjectId,
  id: string,
  input: { caption?: string; productIds?: string[] },
  locale: Locale,
): Promise<OwnStory> {
  const story = Types.ObjectId.isValid(id)
    ? await Story.findOne({ _id: id, storeId }).lean()
    : null;
  if (!story) throw new NotFoundError("Story not found");
  if (story.expiresAt && story.expiresAt <= new Date()) {
    throw new ConflictError("CONFLICT", "Only a live story can be edited");
  }
  const ids = input.productIds && [...new Set(input.productIds)];
  if (ids?.length) {
    const sold = await Offer.distinct("productId", {
      storeId,
      status: "active",
      productId: trusted({ $in: ids }),
    });
    if (sold.length !== ids.length) {
      throw new ValidationError({
        productIds: "Tag only products your store sells",
      });
    }
  }
  const caption = input.caption?.trim();
  const set: Record<string, unknown> = {};
  const unset: Record<string, 1> = {};
  if (input.caption !== undefined) {
    if (caption) set.caption = caption;
    else unset.caption = 1;
  }
  if (ids) set.productIds = ids.map((p) => new Types.ObjectId(p));
  const saved = await Story.findOneAndUpdate(
    { _id: story._id },
    {
      ...(Object.keys(set).length > 0 && { $set: set }),
      ...(Object.keys(unset).length > 0 && { $unset: unset }),
    },
    { returnDocument: "after" },
  ).lean();
  storiesChanged(storeId);
  return (await withCounts([saved!], locale))[0]!;
}

/** The `expire-story` job: a story past its time goes, unless a highlight
 * keeps it. Running it again, or early, changes nothing. */
export async function expireStory(id: string): Promise<void> {
  if (!Types.ObjectId.isValid(id)) return;
  const story = await Story.findById(id).lean();
  if (!story?.expiresAt || story.expiresAt > new Date()) return;
  if (await Highlight.exists({ storyIds: story._id })) return;
  await removeStory(story);
}

/** The admin sweep's share (PRD §8.2): stories whose job was lost. */
export async function sweepStories(): Promise<number> {
  const late = await Story.find({
    expiresAt: trusted({ $lt: new Date(Date.now() - LOST_MS) }),
  })
    .select("_id")
    .lean();
  const kept = new Set(
    (
      await Highlight.distinct("storyIds", {
        storyIds: trusted({ $in: late.map((s) => s._id) }),
      })
    ).map(String),
  );
  const gone = late.filter((s) => !kept.has(String(s._id)));
  for (const s of gone) {
    await expireStory(s._id.toHexString()).catch((err: unknown) =>
      logger.error({ err, story: s._id }, "story sweep step failed"),
    );
  }
  await sweepUploads();
  return gone.length;
}

/** After a highlight lets go of stories: the expired ones go now. */
export function expireReleased(ids: Types.ObjectId[]): void {
  if (!ids.length) return;
  afterResponse("expire released stories", async () => {
    for (const id of ids) await expireStory(id.toHexString());
  });
}

onJob("expire-story", async ({ id }) => {
  await expireStory(String(id));
});
