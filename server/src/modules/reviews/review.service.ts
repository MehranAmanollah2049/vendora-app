import { trusted, Types } from "mongoose";

import {
  ConflictError,
  isDuplicateKeyError,
  NotFoundError,
} from "../../lib/errors.js";
import { localize, type Locale } from "../../lib/locale.js";
import { Product } from "../catalog/product.model.js";
import { deliveredItems } from "../orders/delivered-items.service.js";
import { activeStore } from "../stores/store-page.service.js";
import { User } from "../users/user.model.js";
import { Review } from "./review.model.js";
import type { PostReviewBody } from "./review.schemas.js";
import type { PublicReviewable, PublicStoreReview } from "./review.types.js";

const PAGE = 10;

/** "Omar Faris" → "Omar F.": the whole name is nobody's business. */
export function shortName(name: string): string {
  const [first = "", ...rest] = name.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${[...last][0]}.` : first;
}

/** One page of the reviews that make up a store's rating (PRD §4.15), the
 * newest first, and how many there are per star. */
export async function listStoreReviews(
  slug: string,
  cursor: string | undefined,
  locale: Locale,
) {
  const store = await activeStore(slug);
  const ofStore = {
    storeId: store._id,
    isBuyer: true,
    status: "approved" as const,
  };
  const [ms, id] = cursor?.split("_") ?? [];
  const at = new Date(Number(ms));
  const [found, counts] = await Promise.all([
    Review.find({
      ...ofStore,
      ...(id && {
        $or: [
          { createdAt: trusted({ $lt: at }) },
          { createdAt: at, _id: trusted({ $lt: new Types.ObjectId(id) }) },
        ],
      }),
    })
      .sort({ createdAt: -1, _id: -1 })
      .limit(PAGE + 1)
      .lean(),
    Review.aggregate<{ _id: number; count: number }>([
      { $match: ofStore },
      { $group: { _id: "$rating", count: { $sum: 1 } } },
    ]),
  ]);
  const shown = found.slice(0, PAGE);
  const last = shown.at(-1);
  const [products, users] = await Promise.all([
    Product.find({ _id: trusted({ $in: shown.map((r) => r.productId) }) })
      .select("title slug")
      .lean(),
    User.find({ _id: trusted({ $in: shown.map((r) => r.userId) }) })
      .select("name")
      .lean(),
  ]);
  const productOf = new Map(products.map((p) => [String(p._id), p]));
  const nameOf = new Map(users.map((u) => [String(u._id), u.name]));
  const stars = Object.fromEntries(
    [5, 4, 3, 2, 1].map((n) => [
      n,
      counts.find((c) => c._id === n)?.count ?? 0,
    ]),
  );
  return {
    items: shown.flatMap((r): PublicStoreReview[] => {
      const product = productOf.get(String(r.productId));
      if (!product) return [];
      return [
        {
          id: r._id.toHexString(),
          rating: r.rating,
          title: r.title,
          body: r.body,
          author: shortName(nameOf.get(String(r.userId)) ?? ""),
          createdAt: r.createdAt.toISOString(),
          product: {
            slug: product.slug,
            title: localize(product.title, locale),
          },
          variantLabel: r.variantLabel ?? "",
        },
      ];
    }),
    nextCursor:
      last && found.length > PAGE
        ? `${last.createdAt.getTime()}_${last._id.toHexString()}`
        : null,
    total: counts.reduce((sum, c) => sum + c.count, 0),
    stars,
  };
}

/** What the caller received from a store, the latest first, each product
 * once: a person has one review per product. */
export async function listReviewable(
  userId: Types.ObjectId,
  slug: string,
  locale: Locale,
): Promise<PublicReviewable[]> {
  const store = await activeStore(slug);
  const received = await deliveredItems(userId, { storeId: store._id });
  const latest = [
    ...Map.groupBy(received, (i) => String(i.productId)).values(),
  ].map((items) => items[0]!);
  const ids = trusted({ $in: latest.map((i) => i.productId) });
  const [products, reviews] = await Promise.all([
    Product.find({ _id: ids, status: "approved" }).select("_id").lean(),
    Review.find({ userId, productId: ids }).select("productId").lean(),
  ]);
  const live = new Set(products.map((p) => String(p._id)));
  const reviewed = new Set(reviews.map((r) => String(r.productId)));
  return latest
    .filter((i) => live.has(String(i.productId)))
    .map((i) => ({
      productId: i.productId.toHexString(),
      title: localize(i.title, locale),
      image: i.image,
      variantLabel: i.variantLabel,
      deliveredAt: i.deliveredAt.toISOString(),
      reviewed: reviewed.has(String(i.productId)),
    }));
}

/** Writes the caller's review of a product. It waits for an admin (PRD
 * §4.15.1), so no rating changes yet.
 * shortcut: no second one; 5C makes it an edit, which also has to take an
 * approved review out of the ratings. */
export async function postReview(
  userId: Types.ObjectId,
  id: string,
  { store: slug, ...fields }: PostReviewBody,
): Promise<{ id: string; status: "pending" }> {
  const productId = new Types.ObjectId(id);
  if (!(await Product.exists({ _id: productId, status: "approved" }))) {
    throw new NotFoundError("Product not found");
  }
  const received = await deliveredItems(userId, { productId });
  // Bought in two stores: the one whose page it is written on.
  const store = slug && received.length > 1 ? await activeStore(slug) : null;
  const bought =
    received.find((i) => store && i.storeId.equals(store._id)) ?? received[0];
  try {
    const review = await Review.create({
      ...fields,
      productId,
      userId,
      status: "pending",
      isBuyer: Boolean(bought),
      ...(bought && {
        storeId: bought.storeId,
        variantLabel: bought.variantLabel,
      }),
    });
    return { id: review._id.toHexString(), status: "pending" };
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    throw new ConflictError("CONFLICT", "You already reviewed this product");
  }
}
