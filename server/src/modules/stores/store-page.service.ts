import { trusted, type Types } from "mongoose";

import { inTransaction } from "../../lib/after-commit.js";
import { NotFoundError } from "../../lib/errors.js";
import type { Locale } from "../../lib/locale.js";
import { storeCard } from "./store-card.service.js";
import { StoreLike } from "./store-like.model.js";
import type { PublicStoreDetail, PublicStoreLike } from "./store-page.types.js";
import { Store, type StoreFields } from "./store.model.js";

/** The store of a public page; a suspended one has none. */
export async function activeStore(slug: string): Promise<StoreFields> {
  const store = await Store.findOne({ slug, status: "active" }).lean();
  if (!store) throw new NotFoundError("Store not found");
  return store;
}

export async function storeDetail(
  slug: string,
  locale: Locale,
): Promise<PublicStoreDetail> {
  const store = await activeStore(slug);
  return {
    ...storeCard(store, locale),
    businessType: store.businessType,
    createdAt: store.createdAt.toISOString(),
    shipsInDays: store.stats.shipsInDays,
    returnDays: store.returnDays,
  };
}

/** Likes or unlikes; doing it again changes nothing. */
export async function setStoreLike(
  userId: Types.ObjectId,
  slug: string,
  liked: boolean,
): Promise<{ likes: number; liked: boolean }> {
  const { _id: storeId } = await activeStore(slug);
  const likes = await inTransaction(async (session) => {
    const like = { storeId, userId };
    const changed = liked
      ? (
          await StoreLike.updateOne(
            like,
            { $setOnInsert: like },
            { upsert: true, session },
          )
        ).upsertedCount
      : -(await StoreLike.deleteOne(like, { session })).deletedCount;
    const store = await Store.findByIdAndUpdate(
      storeId,
      { $inc: { likes: changed } },
      { returnDocument: "after", session, timestamps: false },
    ).lean();
    return store!.likes;
  });
  return { likes, liked };
}

/** The stores a person likes. Their counts come along: the ones in the cached
 * pages can be older than the like itself. */
export async function likedStores(
  userId: Types.ObjectId,
): Promise<PublicStoreLike[]> {
  const likes = await StoreLike.find({ userId }).select("storeId").lean();
  const stores = await Store.find({
    _id: trusted({ $in: likes.map((l) => l.storeId) }),
    status: "active",
  })
    .select("slug likes")
    .lean();
  return stores.map(({ slug, likes }) => ({ slug, likes }));
}
