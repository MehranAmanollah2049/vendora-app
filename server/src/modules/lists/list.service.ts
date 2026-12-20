import { trusted, Types } from "mongoose";

import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { Product } from "../catalog/product.model.js";
import { FavoriteList } from "./list.model.js";
import type { FavoriteListFields, PublicList } from "./list.types.js";

const MAX_LISTS = 20;
const MAX_ITEMS = 200;

const toPublic = (list: FavoriteListFields): PublicList => ({
  id: list._id.toHexString(),
  name: list.name,
  isDefault: list.isDefault,
  productIds: list.items
    .toSorted((a, b) => b.addedAt.getTime() - a.addedAt.getTime())
    .map((i) => i.productId.toHexString()),
});

/** Favorites first, then the oldest list first. Favorites is made on the
 * first read, so the client always has its id (PRD §3.17). */
export async function listLists(userId: Types.ObjectId): Promise<PublicList[]> {
  await FavoriteList.updateOne(
    { userId, isDefault: true },
    { $setOnInsert: { name: "Favorites", items: [] } },
    { upsert: true },
  );
  const lists = await FavoriteList.find({ userId })
    .sort({ isDefault: -1, createdAt: 1, _id: 1 })
    .lean();
  return lists.map(toPublic);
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

/** Idempotent: saving a product that is already there changes nothing. */
export async function saveItem(
  userId: Types.ObjectId,
  listId: string,
  productId: string,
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
    { $push: { items: { productId: pid, addedAt: new Date() } } },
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
