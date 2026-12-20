import { Types } from "mongoose";

import { NotFoundError, RateLimitError } from "../../lib/errors.js";
import { consume } from "../../lib/rate-limit.js";
import { recordPrices } from "./price-history.service.js";
import { Product } from "./product.model.js";

/** One view per visitor, product and hour (PRD §4.5). */
const ONE_VIEW = { name: "view", limit: 1, windowSeconds: 60 * 60 };

/** Counts a visitor's view, and keeps today's prices with it. */
export async function countView(id: string, visitor: string): Promise<void> {
  const _id = new Types.ObjectId(id);
  if (!(await Product.exists({ _id, status: "approved" }))) {
    throw new NotFoundError("Product not found");
  }
  try {
    await consume(ONE_VIEW, `${_id.toHexString()}:${visitor}`);
  } catch (error) {
    if (error instanceof RateLimitError) return;
    throw error;
  }
  await Promise.all([
    Product.updateOne(
      { _id },
      { $inc: { "stats.viewCount": 1 } },
      { timestamps: false },
    ),
    recordPrices(_id),
  ]);
}
