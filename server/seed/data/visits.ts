// Recent visits (PRD §3.18): what each person looked at in the last 3 days,
// so "Recently viewed" isn't empty.
import type { Types } from "mongoose";

import type { SeedContext } from "../context.js";
import { DAY, oid, prng, SEED } from "../ids.js";
import type { ProductDoc } from "./products.js";
import type { UserDoc } from "./users.js";

const EACH = 8;

export type VisitDoc = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  productId: Types.ObjectId;
  visitedAt: Date;
};

export function buildVisits(
  ctx: SeedContext,
  users: UserDoc[],
  products: ProductDoc[],
): VisitDoc[] {
  const random = prng(SEED + 7);
  return users.flatMap((user) => {
    const seen = new Set<ProductDoc>();
    while (seen.size < EACH) {
      seen.add(products[Math.floor(random() * products.length)]!);
    }
    return [...seen].map((p) => ({
      _id: oid(`visit:${user._id.toHexString()}:${p.slug}`),
      userId: user._id,
      productId: p._id,
      visitedAt: new Date(ctx.now.getTime() - random() * 3 * DAY),
    }));
  });
}
