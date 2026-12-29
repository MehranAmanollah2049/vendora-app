// Demo stories (PRD §4.26, D28): drawn stories about each store's own
// products, which never expire, so the home row is never empty on a database
// nobody reseeds; likes, comments (and their likes) and views from the
// buyers; and two highlights for every store that keep two older stories
// past their 24 hours, with the store's logo as their cover.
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
import type { SeedContext } from "../context.js";
import { DAY, oid, prng, SEED } from "../ids.js";
import type { OfferDoc } from "./offers.js";
import type { ProductDoc } from "./products.js";
import type { StoreDoc } from "./stores.js";
import type { UserDoc } from "./users.js";

const HOUR = DAY / 24;

/** Shown as written (PRD §3.24): the stores' own words, in English. */
const CAPTIONS: Record<StoryStyle, string[]> = {
  spotlight: ["Ships within two days.", "In stock in every colour."],
  deal: ["Ends Sunday. Tap Shop for the deal.", "Our best price this month."],
  fresh: ["Just landed in our store.", "New this week."],
  pick: ["Our customers love this one.", "The one we recommend most."],
  few: ["Only a few left.", "Last ones in stock."],
};

const COMMENTS = [
  "Is this the newest model?",
  "Ordered one, thanks!",
  "Do you ship to Erbil?",
  "Looks great in person.",
  "Any other colours coming?",
];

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
    expiresAt: number | null,
  ) => {
    const style = styleOf(p.onSale, p.few, i);
    const captions = CAPTIONS[style];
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
      ...(expiresAt === null && { isDemo: true }),
      createdAt: new Date(createdAt),
      expiresAt: expiresAt === null ? null : new Date(expiresAt),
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

  const live = new Map<string, Types.ObjectId[]>();
  stores.forEach((store, s) => {
    const n = store.isPlatform ? 3 : 1 + Math.floor(random() * 3);
    // Every store a different age, so the row isn't in seed order.
    const newest = now - (s * 1.5 + 0.5) * HOUR;
    const made = pickFor(store, n).map((p, i) =>
      add(store, `demo-${i}`, p, i, newest - (n - 1 - i) * HOUR, null),
    );
    live.set(
      store.slug,
      made.map((x) => x._id),
    );
  });

  // A few comments on the first stories, and the store answering one.
  for (const story of stories.filter((_, i) => i % 3 === 0)) {
    const store = stores.find((x) => x._id.equals(story.storeId))!;
    const count = 1 + Math.floor(random() * 3);
    for (let i = 0; i < count; i++) {
      const u = buyers[Math.floor(random() * buyers.length)]!;
      comments.push({
        _id: oid(`story-comment:${String(story._id)}:${i}`),
        storyId: story._id,
        userId: u._id,
        body: COMMENTS[Math.floor(random() * COMMENTS.length)]!,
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
        body: "Thanks for asking! Send us a message from the store page.",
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
    for (const u of buyers.filter((b) => !b._id.equals(c.userId)).slice(0, n)) {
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

  // Every store's highlights, Vendora's too, keep two stories past their 24
  // hours and show the store's logo as their cover (owner, 2026-12-29;
  // Vendora's mark has no image, so its rings draw it; TechHub's ids as they
  // were).
  const highlights: HighlightFields[] = [];
  stores.forEach((store, s) => {
    const older = pickFor(store, 2).map((p, i) =>
      add(
        store,
        `old-${i}`,
        p,
        i + 1,
        now - (3 + i) * DAY,
        now - (2 + i) * DAY,
      ),
    );
    if (older.length < 2) return;
    const own = live.get(store.slug) ?? [];
    highlights.push(
      {
        _id: oid(`highlight:${store.slug}:new`),
        storeId: store._id,
        title: "New in",
        storyIds: [older[0]!._id, ...own.slice(0, 2)],
        coverImage: store.logo ?? null,
        createdAt: new Date(now - (10 + s) * DAY),
      },
      {
        _id: oid(`highlight:${store.slug}:best`),
        storeId: store._id,
        title: "Best sellers",
        storyIds: [older[1]!._id, ...own.slice(2)],
        coverImage: store.logo ?? null,
        createdAt: new Date(now - (9 + s) * DAY),
      },
    );
  });

  return {
    stories,
    storyLikes: likes,
    storyComments: comments,
    storyCommentLikes: commentLikes,
    storyViews: views,
    highlights,
  };
}
