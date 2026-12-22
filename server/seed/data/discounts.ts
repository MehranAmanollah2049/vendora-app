// Discount codes (PRD §3.15) to try at checkout: ours, a seller's and one that
// is over.
import type { DiscountCodeFields } from "../../src/modules/discounts/discount-code.model.js";
import type { SeedContext } from "../context.js";
import { DAY, oid } from "../ids.js";

export function buildDiscountCodes(ctx: SeedContext): DiscountCodeFields[] {
  const inDays = (days: number) => new Date(ctx.now.getTime() + days * DAY);
  const code = (
    text: string,
    more: Pick<DiscountCodeFields, "type" | "value"> &
      Partial<DiscountCodeFields>,
  ): DiscountCodeFields => ({
    _id: oid(`discount-code:${text}`),
    code: text,
    storeId: null,
    minSubtotal: 0,
    startsAt: inDays(-7),
    endsAt: inDays(90),
    // So the demo can use them more than once.
    perUserLimit: 100,
    scope: {},
    usedCount: 0,
    isActive: true,
    createdAt: inDays(-7),
    updatedAt: inDays(-7),
    ...more,
  });
  return [
    code("WINTER10", {
      type: "percent",
      value: 10,
      maxDiscount: 6000,
      scope: { platformOnly: true },
    }),
    code("TECHHUB15", {
      type: "fixed",
      value: 1500,
      minSubtotal: 10_000,
      storeId: oid("store:techhub"),
    }),
    code("SUMMER20", { type: "percent", value: 20, endsAt: inDays(-1) }),
  ];
}
