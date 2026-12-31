// Settings singleton with the PRD §3.22 defaults, plus free shipping over $1,000,
// as on the home board.
import type { SeedContext } from "../context.js";
import { oid } from "../ids.js";

export function buildSettings(ctx: SeedContext) {
  return [
    {
      _id: oid("settings"),
      autoProcess: { enabled: true, intervalSec: 10 },
      commissionRate: 0.05,
      shippingFee: 500,
      freeShippingOver: 100_000,
      paymentTimeoutMin: 15,
      storyEveryHours: 36,
      createdAt: ctx.now,
      updatedAt: ctx.now,
    },
  ];
}
