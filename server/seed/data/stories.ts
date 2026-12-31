// Demo stories (PRD §4.26): only older ones, past their 24 hours, kept by
// two highlights for every store with the store's logo as their cover, with
// likes, comments (and their likes) and views from the buyers. The live row
// is the story generator's: every reset starts a fresh batch (owner,
// 2026-12-30).
import type { Types } from "mongoose";

import type {
  HighlightFields,
  StoryCommentFields,
  StoryCommentLikeFields,
  StoryLikeFields,
  StoryViewFields,
} from "../../src/modules/stories/story-social.model.js";
import type {
  StoryFields,
  StoryStyle,
} from "../../src/modules/stories/story.model.js";
import {
  STORE_REPLY,
  STORY_COMMENTS,
  STYLE_CAPTIONS,
} from "../../src/modules/stories/story-captions.js";
import type { SeedContext } from "../context.js";
import { DAY, oid, prng, SEED } from "../ids.js";
import type { OfferDoc } from "./offers.js";
import type { ProductDoc } from "./products.js";
import type { StoreDoc } from "./stores.js";
import type { UserDoc } from "./users.js";

const HOUR = DAY / 24;

export function buildStories(
  ctx: SeedContext,
  stores: StoreDoc[],
  products: ProductDoc[],
  offers: OfferDoc[],
  users: UserDoc[],
) {
  const random = prng(SEED + 14);
  const now = ctx.now.getTime();
  const buyers = users.filter((u) => u.role === "user" && !u.storeId);
  const stories: StoryFields[] = [];
  const likes: StoryLikeFields[] = [];
  const comments: StoryCommentFields[] = [];
  const commentLikes: StoryCommentLikeFields[] = [];
  const views: StoryViewFields[] = [];

  const pickFor = (store: StoreDoc, n: number) => {
    const sold = offers.filter(
      (o) =>
        o.storeId.equals(store._id) &&
        o.status === "active" &&
        o.stock - o.reserved > 0,
    );
    const ids = [...new Set(sold.map((o) => String(o.productId)))].sort(
      () => random() - 0.5,
    );
    return ids.slice(0, n).map((id) => {
      const product = products.find((p) => String(p._id) === id)!;
      const own = sold.filter((o) => String(o.productId) === id);
      const onSale = own.some(
        (o) =>
          o.salePrice && o.saleStartsAt! <= ctx.now && ctx.now < o.saleEndsAt!,
      );
      const few = own.every((o) => o.stock - o.reserved <= 3);
      return { product, onSale, few };
    });
  };

  const styleOf = (onSale: boolean, few: boolean, i: number): StoryStyle =>
    onSale
      ? "deal"
      : few
        ? "few"
        : (["spotlight", "fresh", "pick"] as const)[i % 3]!;

  const add = (
    store: StoreDoc,
    key: string,
    p: { product: ProductDoc; onSale: boolean; few: boolean },
    i: number,
    createdAt: number,
  ) => {
    const style = styleOf(p.onSale, p.few, i);
    const captions = STYLE_CAPTIONS[style];
    const story: StoryFields = {
      _id: oid(`story:${store.slug}:${key}`),
      storeId: store._id,
      kind: "image",
      media: p.product.images[0]!.url,
      productIds: [p.product._id],
      style,
      ...(random() < 0.7 && {
        caption: captions[Math.floor(random() * captions.length)]!,
      }),
      likeCount: 0,
      commentCount: 0,
      viewCount: 0,
      clickCount: Math.floor(random() * 12),
      createdAt: new Date(createdAt),
      expiresAt: new Date(createdAt + DAY),
    };
    stories.push(story);
    for (const u of buyers) {
      if (random() < 0.45) {
        views.push({
          _id: oid(`story-view:${String(story._id)}:${u.email}`),
          storyId: story._id,
          userId: u._id,
          at: new Date(createdAt + random() * 2 * HOUR),
        });
        story.viewCount++;
        if (random() < 0.35) {
          likes.push({
            _id: oid(`story-like:${String(story._id)}:${u.email}`),
            storyId: story._id,
            userId: u._id,
            createdAt: new Date(createdAt + 2 * HOUR),
          });
          story.likeCount++;
        }
      }
    }
    return story;
  };

  // Every store's highlights, Vendora's too, keep stories past their 24
  // hours and show the store's logo as their cover (owner, 2026-12-29;
  // Vendora's mark has no image, so its rings draw it; TechHub's ids as they
  // were).
  const highlights: HighlightFields[] = [];
  stores.forEach((store, s) => {
    const older = pickFor(store, 4).map((p, i) =>
      add(store, `old-${i}`, p, i + 1, now - (3 + i) * DAY),
    );
    if (older.length < 2) return;
    highlights.push(
      {
        _id: oid(`highlight:${store.slug}:new`),
        storeId: store._id,
        title: "New in",
        storyIds: older.filter((_, i) => i % 2 === 0).map((x) => x._id),
        coverImage: store.logo ?? null,
        createdAt: new Date(now - (10 + s) * DAY),
      },
      {
        _id: oid(`highlight:${store.slug}:best`),
        storeId: store._id,
        title: "Best sellers",
        storyIds: older.filter((_, i) => i % 2 === 1).map((x) => x._id),
        coverImage: store.logo ?? null,
        createdAt: new Date(now - (9 + s) * DAY),
      },
    );
  });

  // Only who watched a story comments on it or likes its comments, so its
  // views are never fewer than its talk (owner, 2026-12-31).
  const watched = (storyId: Types.ObjectId) =>
    buyers.filter((b) =>
      views.some((v) => v.storyId.equals(storyId) && v.userId.equals(b._id)),
    );

  // A few comments on the first stories, and the store answering one.
  for (const story of stories.filter((_, i) => i % 3 === 0)) {
    const store = stores.find((x) => x._id.equals(story.storeId))!;
    const viewers = watched(story._id);
    if (!viewers.length) continue;
    const count = 1 + Math.floor(random() * 3);
    for (let i = 0; i < count; i++) {
      const u = viewers[Math.floor(random() * viewers.length)]!;
      comments.push({
        _id: oid(`story-comment:${String(story._id)}:${i}`),
        storyId: story._id,
        userId: u._id,
        body: STORY_COMMENTS[Math.floor(random() * STORY_COMMENTS.length)]!,
        createdAt: new Date(story.createdAt.getTime() + (i + 1) * 20 * 60_000),
        deletedAt: null,
        likeCount: 0,
      });
    }
    const owner = users.find(
      (u) => store.ownerId && u._id.equals(store.ownerId),
    );
    if (owner) {
      comments.push({
        _id: oid(`story-comment:${String(story._id)}:reply`),
        storyId: story._id,
        userId: owner._id,
        body: STORE_REPLY,
        parentId: oid(`story-comment:${String(story._id)}:0`),
        createdAt: new Date(story.createdAt.getTime() + 90 * 60_000),
        deletedAt: null,
        likeCount: 0,
      });
    }
    story.commentCount = comments.filter((c) =>
      c.storyId.equals(story._id),
    ).length;
  }

  // About half the comments liked by a few buyers.
  for (const c of comments) {
    const n = random() < 0.5 ? 1 + Math.floor(random() * 3) : 0;
    const voters = watched(c.storyId).filter((b) => !b._id.equals(c.userId));
    for (const u of voters.slice(0, n)) {
      commentLikes.push({
        _id: oid(`story-comment-like:${String(c._id)}:${u.email}`),
        storyId: c.storyId,
        commentId: c._id,
        voter: `user:${String(u._id)}`,
        createdAt: new Date(c.createdAt.getTime() + 30 * 60_000),
      });
      c.likeCount++;
    }
  }

  return {
    stories,
    storyLikes: likes,
    storyComments: comments,
    storyCommentLikes: commentLikes,
    storyViews: views,
    highlights,
  };
}
