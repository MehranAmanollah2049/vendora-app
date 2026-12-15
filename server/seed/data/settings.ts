// Settings singleton with the PRD §3.22 defaults.
import type { SeedContext } from "../context.js";
import { oid } from "../ids.js";

export function buildSettings(ctx: SeedContext) {
  return [
    {
      _id: oid("settings"),
      autoProcess: { enabled: true, intervalSec: 10 },
      commissionRate: 0.05,
      shippingFee: 500,
      freeShippingOver: null,
      paymentTimeoutMin: 15,
      createdAt: ctx.now,
      updatedAt: ctx.now,
    },
  ];
}
