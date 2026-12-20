// Likes of the stores (PRD §3.23) by some of the buyers; fills `Store.likes`.
import type { StoreLikeFields } from "../../src/modules/stores/store-like.model.js";
import type { SeedContext } from "../context.js";
import { DAY, oid, prng, SEED } from "../ids.js";
import type { StoreDoc } from "./stores.js";
import type { UserDoc } from "./users.js";

export function buildStoreLikes(
  ctx: SeedContext,
  stores: StoreDoc[],
  users: UserDoc[],
): StoreLikeFields[] {
  const random = prng(SEED + 10);
  const buyers = users.filter((u) => u.role === "user" && !u.storeId);
  return stores.flatMap((store) => {
    const share = 0.2 + random() * 0.5;
    const likes = buyers
      .filter(() => random() < share)
      // Never all of them: a new like is still possible.
      .slice(0, buyers.length - 2)
      .map((u) => ({
        _id: oid(`store-like:${store.slug}:${u.email}`),
        storeId: store._id,
        userId: u._id,
        createdAt: new Date(ctx.now.getTime() - random() * 150 * DAY),
      }));
    store.likes = likes.length;
    return likes;
  });
}
