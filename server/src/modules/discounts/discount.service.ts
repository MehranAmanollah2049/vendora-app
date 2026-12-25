import { trusted, type ClientSession, type Types } from "mongoose";

import { ConflictError } from "../../lib/errors.js";
import type { offersOf } from "../cart/cart-view.service.js";
import type { PublicCart } from "../cart/cart.types.js";
import { Category } from "../catalog/category.model.js";
import {
  DiscountCode,
  type DiscountCodeFields,
} from "./discount-code.model.js";
import { Redemption } from "./redemption.model.js";

/** What a code takes off a cart. */
export type Discount = {
  code: DiscountCodeFields;
  /** Cents. */
  amount: number;
  /** Units it applies to. */
  itemCount: number;
  /** The one store it is for, if it is. */
  storeName: string | null;
  /** `amount`, split by store id. */
  shares: Map<string, number>;
};

/** Splits `amount` in proportion to `parts`. The cents that rounding leaves
 * go one each to the largest, so no part ever gets more than itself. */
export function split(amount: number, parts: number[]): number[] {
  const total = parts.reduce((sum, p) => sum + p, 0);
  const shares = parts.map((p) => Math.floor((amount * p) / total));
  const left = amount - shares.reduce((sum, s) => sum + s, 0);
  const largest = parts
    .map((part, i) => ({ part, i }))
    .sort((a, b) => b.part - a.part);
  for (const { i } of largest.slice(0, left)) shares[i]!++;
  return shares;
}

/** A line a code can count: what is bought, at the price it is bought at. */
export type CodeLine = { offerId: string; price: number; qty: number };

/** The cart's lines that can be bought. */
export const cartLines = (cart: PublicCart): CodeLine[] =>
  cart.shipments.flatMap((s) => s.lines).filter((l) => l.stock > 0);

/** Checks a code against what is bought (a cart's lines, or an unpaid
 * order's) and works out what it takes off (PRD §4.14). Throws the reason
 * when it can't be used. */
export async function discountOf(
  text: string,
  userId: Types.ObjectId,
  buying: CodeLine[],
  offers: Awaited<ReturnType<typeof offersOf>>,
): Promise<Discount> {
  const code = await DiscountCode.findOne({ code: text }).lean();
  if (!code?.isActive) {
    throw new ConflictError("CODE_NOT_FOUND", "This code doesn't exist");
  }
  const now = new Date();
  if (code.startsAt > now) {
    throw new ConflictError("CODE_NOT_STARTED", "This code hasn't started yet");
  }
  if (code.endsAt && code.endsAt <= now) {
    throw new ConflictError("CODE_EXPIRED", "This code has expired");
  }
  if (code.totalLimit !== undefined && code.usedCount >= code.totalLimit) {
    throw usedUp();
  }
  const used = await Redemption.countDocuments({ codeId: code._id, userId });
  if (used >= code.perUserLimit) throw userLimit();

  const lines = buying.flatMap((line) => {
    const found = offers.get(line.offerId);
    return found ? [{ ...line, ...found }] : [];
  });
  const { categoryIds, brandIds, platformOnly } = code.scope;
  const inScope = categoryIds?.length
    ? new Set(
        (
          await Category.find({
            _id: trusted({ $in: lines.map((l) => l.product.categoryId) }),
          })
            .select("ancestors")
            .lean()
        )
          .filter((c) =>
            [c._id, ...c.ancestors].some((id) =>
              categoryIds.some((wanted) => wanted.equals(id)),
            ),
          )
          .map((c) => String(c._id)),
      )
    : undefined;
  const eligible = lines.filter(
    ({ product, store }) =>
      (!code.storeId || store._id.equals(code.storeId)) &&
      (!platformOnly || store.isPlatform) &&
      (!inScope || inScope.has(String(product.categoryId))) &&
      (!brandIds?.length || brandIds.some((id) => product.brandId?.equals(id))),
  );
  if (eligible.length === 0) {
    throw new ConflictError(
      "CODE_NO_ELIGIBLE_ITEMS",
      "None of your items qualify for this code",
    );
  }

  const byStore = new Map<string, number>();
  for (const { store, price, qty } of eligible) {
    const id = String(store._id);
    byStore.set(id, (byStore.get(id) ?? 0) + price * qty);
  }
  const parts = [...byStore.values()];
  const subtotal = parts.reduce((sum, p) => sum + p, 0);
  if (subtotal < code.minSubtotal) {
    throw new ConflictError("CODE_MIN_SUBTOTAL", "Your items cost too little", {
      missing: code.minSubtotal - subtotal,
    });
  }
  const amount =
    code.type === "fixed"
      ? Math.min(code.value, subtotal)
      : Math.min(
          Math.round((subtotal * code.value) / 100),
          code.maxDiscount ?? Infinity,
        );
  const shares = split(amount, parts);
  return {
    code,
    amount,
    itemCount: eligible.reduce((sum, l) => sum + l.qty, 0),
    storeName: code.storeId || platformOnly ? eligible[0]!.store.name : null,
    shares: new Map([...byStore.keys()].map((id, i) => [id, shares[i]!])),
  };
}

const usedUp = () =>
  new ConflictError("CODE_USED_UP", "This code has been used up");
const userLimit = () =>
  new ConflictError("CODE_USER_LIMIT", "You have already used this code");

/** Takes one use of the code for an order, in its transaction: an unpaid
 * order holds it as it holds its stock, so no limit is ever passed. */
export async function claimCode(
  { code, amount }: Discount,
  userId: Types.ObjectId,
  orderId: Types.ObjectId,
  session: ClientSession,
): Promise<void> {
  // First, so two orders at once write the same document and one starts over.
  const { matchedCount } = await DiscountCode.updateOne(
    {
      _id: code._id,
      isActive: true,
      ...(code.totalLimit !== undefined && {
        usedCount: trusted({ $lt: code.totalLimit }),
      }),
    },
    { $inc: { usedCount: 1 } },
    { session },
  );
  if (matchedCount === 0) throw usedUp();
  const used = await Redemption.countDocuments({
    codeId: code._id,
    userId,
  }).session(session);
  if (used >= code.perUserLimit) throw userLimit();
  await Redemption.create([{ codeId: code._id, userId, orderId, amount }], {
    session,
  });
}

/** Gives the use back when the order ends unpaid or is cancelled whole. */
export async function releaseCode(
  orderId: Types.ObjectId,
  session: ClientSession,
): Promise<void> {
  const used = await Redemption.findOneAndDelete(
    { orderId },
    { session },
  ).lean();
  if (!used) return;
  await DiscountCode.updateOne(
    { _id: used.codeId },
    { $inc: { usedCount: -1 } },
    { session },
  );
}
