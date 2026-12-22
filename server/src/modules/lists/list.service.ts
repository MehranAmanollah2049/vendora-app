import { trusted, Types } from "mongoose";

import { ConflictError, NotFoundError } from "../../lib/errors.js";
import type { Locale } from "../../lib/locale.js";
import { cardOffers, productCards } from "../catalog/product-card.service.js";
import type { PublicProductCard } from "../catalog/product-card.types.js";
import { Product } from "../catalog/product.model.js";
import { FavoriteList } from "./list.model.js";
import type { FavoriteListFields, PublicList } from "./list.types.js";

const MAX_LISTS = 20;
const MAX_ITEMS = 200;
const PREVIEWS = 4;

const newestIds = (list: FavoriteListFields) =>
  list.items
    .toSorted((a, b) => b.addedAt.getTime() - a.addedAt.getTime())
    .map((i) => i.productId.toHexString());

/** `photos`: product id → its cover, for the approved ones. */
const toPublic = (
  list: FavoriteListFields,
  photos = new Map<string, string>(),
): PublicList => {
  const productIds = newestIds(list);
  return {
    id: list._id.toHexString(),
    name: list.name,
    isDefault: list.isDefault,
    productIds,
    previews: productIds
      .flatMap((id) => photos.get(id) ?? [])
      .slice(0, PREVIEWS),
  };
};

/** Made the first time it is needed (PRD §3.17). */
const favorites = (userId: Types.ObjectId) =>
  FavoriteList.findOneAndUpdate(
    { userId, isDefault: true },
    { $setOnInsert: { name: "Favorites", items: [] } },
    { upsert: true, returnDocument: "after", lean: true },
  );

/** Favorites first, then the oldest list first. Favorites is made on the
 * first read, so the client always has its id. */
export async function listLists(userId: Types.ObjectId): Promise<PublicList[]> {
  await favorites(userId);
  const lists = await FavoriteList.find({ userId })
    .sort({ isDefault: -1, createdAt: 1, _id: 1 })
    .lean();
  // A few more than shown, so a product off sale doesn't leave a gap.
  const wanted = lists.flatMap((l) => newestIds(l).slice(0, PREVIEWS * 2));
  const products = await Product.find({
    _id: trusted({ $in: wanted.map((id) => new Types.ObjectId(id)) }),
    status: "approved",
  })
    .select("images")
    .lean();
  const photos = new Map(
    products.flatMap((p) =>
      p.images[0] ? [[p._id.toHexString(), p.images[0].url] as const] : [],
    ),
  );
  return lists.map((list) => toPublic(list, photos));
}

export async function createList(
  userId: Types.ObjectId,
  name: string,
): Promise<PublicList> {
  // shortcut: two creates at once can pass 20 by one, fine for a personal cap.
  if ((await FavoriteList.countDocuments({ userId })) >= MAX_LISTS) {
    throw new ConflictError("CONFLICT", "You have the most lists allowed");
  }
  const list = await FavoriteList.create({
    userId,
    name,
    isDefault: false,
    items: [],
  });
  return toPublic(list.toObject());
}

/** Favorites keeps its name and can't be deleted (PRD §3.17). */
async function ownCustomList(userId: Types.ObjectId, id: string) {
  const list = await FavoriteList.findOne({
    _id: new Types.ObjectId(id),
    userId,
  });
  if (!list) throw new NotFoundError();
  if (list.isDefault) {
    throw new ConflictError("CONFLICT", "Favorites can't be changed");
  }
  return list;
}

export async function renameList(
  userId: Types.ObjectId,
  id: string,
  name: string,
): Promise<{ id: string; name: string }> {
  const list = await ownCustomList(userId, id);
  list.name = name;
  await list.save();
  return { id, name };
}

/** Its products go with it. */
export async function deleteList(
  userId: Types.ObjectId,
  id: string,
): Promise<void> {
  const list = await ownCustomList(userId, id);
  await list.deleteOne();
}

/** Idempotent: saving a product that is already there changes nothing. */
export async function saveItem(
  userId: Types.ObjectId,
  listId: string,
  productId: string,
  from: Pick<FavoriteListFields["items"][number], "offerIds" | "fromCart"> = {},
): Promise<void> {
  const _id = new Types.ObjectId(listId);
  const pid = new Types.ObjectId(productId);
  const product = await Product.exists({ _id: pid, status: "approved" });
  if (!product) throw new NotFoundError();

  // One conditional push: never twice, never past 200.
  const { matchedCount } = await FavoriteList.updateOne(
    {
      _id,
      userId,
      "items.productId": trusted({ $ne: pid }),
      [`items.${MAX_ITEMS - 1}`]: trusted({ $exists: false }),
    },
    { $push: { items: { productId: pid, addedAt: new Date(), ...from } } },
  );
  if (matchedCount === 1) return;
  const list = await FavoriteList.findOne({ _id, userId })
    .select("items.productId")
    .lean();
  if (!list) throw new NotFoundError();
  if (!list.items.some((i) => i.productId.equals(pid))) {
    throw new ConflictError("CONFLICT", "This list is full");
  }
}

/** A list's products as cards, newest first. At most 200, so never paged
 * (PRD §14.6). Products no longer approved are left out. */
export async function listItems(
  userId: Types.ObjectId,
  listId: string,
  locale: Locale,
): Promise<PublicProductCard[]> {
  const list = await FavoriteList.findOne({
    _id: new Types.ObjectId(listId),
    userId,
  }).lean();
  if (!list) throw new NotFoundError();
  const ids = newestIds(list).map((id) => new Types.ObjectId(id));
  return productCards(await cardOffers(ids), locale);
}

/** Out of one list, to the front of another (PRD §4.6). The product must be
 * in the first one; the second follows `saveItem`'s rules. */
export async function moveItem(
  userId: Types.ObjectId,
  listId: string,
  productId: string,
  toListId: string,
): Promise<void> {
  const from = await FavoriteList.exists({
    _id: new Types.ObjectId(listId),
    userId,
    "items.productId": new Types.ObjectId(productId),
  });
  if (!from) throw new NotFoundError();
  if (toListId === listId) return;
  // Saved first: a failure leaves the product where it was. Two writes, not
  // one transaction: at worst it ends up in both lists, never in none.
  await saveItem(userId, toListId, productId);
  await removeItem(userId, listId, productId);
}

/** Idempotent; a product that is gone can still be taken out. */
export async function removeItem(
  userId: Types.ObjectId,
  listId: string,
  productId: string,
): Promise<void> {
  const { matchedCount } = await FavoriteList.updateOne(
    { _id: new Types.ObjectId(listId), userId },
    { $pull: { items: { productId: new Types.ObjectId(productId) } } },
  );
  if (matchedCount === 0) throw new NotFoundError();
}

/** "Save for later" (PRD §4.8): the product in Favorites, with the offer that
 * was in the cart. */
export async function saveOffer(
  userId: Types.ObjectId,
  productId: Types.ObjectId,
  offerId: Types.ObjectId,
): Promise<void> {
  const { _id } = (await favorites(userId))!;
  const { matchedCount } = await FavoriteList.updateOne(
    { _id, "items.productId": productId },
    {
      $addToSet: { "items.$.offerIds": offerId },
      $set: { "items.$.addedAt": new Date() },
    },
  );
  if (matchedCount === 1) return;
  await saveItem(userId, _id.toHexString(), productId.toHexString(), {
    offerIds: [offerId],
    fromCart: true,
  });
}

/** The offers saved for later, the newest first. */
export async function savedOffers(
  userId: Types.ObjectId,
): Promise<Types.ObjectId[]> {
  const list = await FavoriteList.findOne({ userId, isDefault: true }).lean();
  return (list?.items ?? [])
    .toSorted((a, b) => b.addedAt.getTime() - a.addedAt.getTime())
    .flatMap((i) => (i.offerIds ?? []).toReversed());
}

/** Back in the cart. A product that was a favorite before stays one. */
export async function dropSavedOffer(
  userId: Types.ObjectId,
  offerId: Types.ObjectId,
): Promise<void> {
  const mine = { userId, isDefault: true };
  await FavoriteList.updateOne(
    { ...mine, "items.offerIds": offerId },
    { $pull: { "items.$.offerIds": offerId } },
  );
  await FavoriteList.updateOne(mine, {
    $pull: { items: { fromCart: true, offerIds: { $size: 0 } } },
  });
}
