// Favorites lists (PRD §3.17): everyone's Favorites holds a few products, and
// the demo buyer also has two lists of their own, so the hearts open
// "Save to list".
import type { Types } from "mongoose";

import type { SeedContext } from "../context.js";
import { DAY, oid, prng, SEED } from "../ids.js";
import type { ProductDoc } from "./products.js";
import type { UserDoc } from "./users.js";

const EACH = 4;
const OWN_LISTS = ["Birthday ideas", "Home office"];

export type FavoriteListDoc = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  name: string;
  isDefault: boolean;
  items: { productId: Types.ObjectId; addedAt: Date }[];
  createdAt: Date;
  updatedAt: Date;
};

export function buildLists(
  ctx: SeedContext,
  users: UserDoc[],
  products: ProductDoc[],
): FavoriteListDoc[] {
  const random = prng(SEED + 8);
  const list = (
    user: UserDoc,
    name: string,
    isDefault: boolean,
  ): FavoriteListDoc => {
    const picked = new Set<ProductDoc>();
    while (picked.size < EACH) {
      picked.add(products[Math.floor(random() * products.length)]!);
    }
    const createdAt = new Date(ctx.now.getTime() - 30 * DAY);
    return {
      _id: oid(`list:${user._id.toHexString()}:${name}`),
      userId: user._id,
      name,
      isDefault,
      items: [...picked].map((p) => ({
        productId: p._id,
        addedAt: new Date(ctx.now.getTime() - random() * 20 * DAY),
      })),
      createdAt,
      updatedAt: createdAt,
    };
  };
  return users.flatMap((user) => [
    list(user, "Favorites", true),
    ...(user.email === "user@example.com"
      ? OWN_LISTS.map((name) => list(user, name, false))
      : []),
  ]);
}
