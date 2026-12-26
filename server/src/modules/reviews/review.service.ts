import { trusted, Types, type ClientSession } from "mongoose";

import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import {
  ConflictError,
  isDuplicateKeyError,
  NotFoundError,
} from "../../lib/errors.js";
import { localize, type Locale } from "../../lib/locale.js";
import { pageOf, rankItems } from "../../lib/ranked-page.js";
import { scheduleAuto } from "../autoprocess/auto-schedule.js";
import { approveOwn } from "../autoprocess/autoprocess.service.js";
import { refreshRating } from "../catalog/product-stats.service.js";
import { Product } from "../catalog/product.model.js";
import { deliveredItems } from "../orders/delivered-items.service.js";
import { activeStore } from "../stores/store-page.service.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import { postText, translatePost } from "./post-translation.service.js";
import { scheduleSummary } from "./review-summary.service.js";
import { Review, type ReviewFields } from "./review.model.js";
import { Question } from "../questions/question.model.js";
import type { ListReviewsQuery, PostReviewBody } from "./review.schemas.js";
import type {
  MyPostCounts,
  PostProduct,
  PublicMyReview,
  PublicOwnReview,
  PublicReview,
  PublicReviewable,
  PublicStoreReview,
  PublicVote,
} from "./review.types.js";
import { Vote } from "./vote.model.js";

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
      .select("name avatarUrl")
      .lean(),
  ]);
  const productOf = new Map(products.map((p) => [String(p._id), p]));
  const nameOf = new Map(users.map((u) => [String(u._id), u.name]));
  const photoOf = new Map(users.map((u) => [String(u._id), u.avatarUrl]));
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
      const { title, body, original } = postText(
        "review",
        textOf(r),
        r,
        locale,
      );
      return [
        {
          id: r._id.toHexString(),
          rating: r.rating,
          title,
          body,
          author: shortName(nameOf.get(String(r.userId)) ?? ""),
          authorPhoto: photoOf.get(String(r.userId)) ?? null,
          createdAt: r.createdAt.toISOString(),
          product: {
            slug: product.slug,
            title: localize(product.title, locale),
          },
          variantLabel: r.variantLabel ?? "",
          original: original && {
            lang: original.lang,
            title: original.title,
            body: original.body,
          },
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

/** The public reviews of a product (PRD §4.15): one page, and the rating they
 * add up to.
 * shortcut: every review is ranked in memory for each page; rank in the
 * database when a product has thousands. */
export async function listReviews(
  id: string,
  { sort, stars, limit, cursor }: ListReviewsQuery,
  locale: Locale,
) {
  const productId = new Types.ObjectId(id);
  if (!(await Product.exists({ _id: productId, status: "approved" }))) {
    throw new NotFoundError("Product not found");
  }
  const all = await Review.find({ productId, status: "approved" })
    .select("rating likes dislikes isBuyer createdAt")
    .lean();
  const ranked = rankItems(
    stars ? all.filter((r) => r.rating === stars) : all,
    (r) => {
      const first = {
        helpful: r.dislikes - r.likes,
        newest: 0,
        buyers: r.isBuyer ? 0 : 1,
      }[sort];
      return [first, -r.createdAt.getTime(), r._id.toHexString()];
    },
  );
  const { items, nextCursor } = pageOf(ranked, cursor, limit);
  const reviews = await Review.find({
    _id: trusted({ $in: items.map((r) => r._id) }),
  }).lean();
  const [users, stores] = await Promise.all([
    User.find({ _id: trusted({ $in: reviews.map((r) => r.userId) }) })
      .select("name avatarUrl")
      .lean(),
    Store.find({
      _id: trusted({ $in: reviews.flatMap((r) => r.storeId ?? []) }),
    })
      .select("name")
      .lean(),
  ]);
  const reviewOf = new Map(reviews.map((r) => [String(r._id), r]));
  const photoOf = new Map(users.map((u) => [String(u._id), u.avatarUrl]));
  const nameOf = new Map(
    [...users, ...stores].map((x) => [String(x._id), x.name]),
  );
  return {
    items: items.flatMap(({ _id }): PublicReview[] => {
      const r = reviewOf.get(String(_id));
      if (!r) return [];
      return [
        {
          ...written(r, locale),
          author: shortName(nameOf.get(String(r.userId)) ?? ""),
          authorPhoto: photoOf.get(String(r.userId)) ?? null,
          isBuyer: r.isBuyer,
          variantLabel: r.variantLabel ?? "",
          store: nameOf.get(String(r.storeId)) ?? null,
          likes: r.likes,
          dislikes: r.dislikes,
          createdAt: r.createdAt.toISOString(),
        },
      ];
    }),
    nextCursor,
    total: all.length,
    avg: averageOf(all),
    stars: Object.fromEntries(
      [5, 4, 3, 2, 1].map((n) => [n, all.filter((r) => r.rating === n).length]),
    ),
  };
}

const averageOf = (rated: { rating: number }[]) =>
  Math.round(
    (rated.reduce((sum, r) => sum + r.rating, 0) / (rated.length || 1)) * 100,
  ) / 100;

/** The text the author wrote. */
const textOf = ({ title, body, pros, cons }: ReviewFields) => ({
  title,
  body,
  pros,
  cons,
});

/** What the author filled in, the text in `locale` (PRD §4.15). */
export const written = (r: ReviewFields, locale: Locale) => ({
  id: r._id.toHexString(),
  rating: r.rating,
  recommend: r.recommend ?? null,
  ...postText("review", textOf(r), r, locale),
});

/** What the caller has on a product's reviews: their own one, and their
 * votes. Apart from the list, which is the same for everyone. */
export async function ownReview(
  userId: Types.ObjectId,
  id: string,
  locale: Locale,
): Promise<{ review: PublicOwnReview | null; votes: PublicVote[] }> {
  const productId = new Types.ObjectId(id);
  const [own, reviews] = await Promise.all([
    Review.findOne({ productId, userId }).lean(),
    Review.find({ productId, status: "approved" })
      .select("likes dislikes")
      .lean(),
  ]);
  const votes = await Vote.find({
    targetType: "review",
    targetId: trusted({ $in: reviews.map((r) => r._id) }),
    userId,
  }).lean();
  return {
    review: own && { ...written(own, locale), status: own.status },
    votes: votes.map(({ targetId, value }) => {
      const { likes, dislikes } = reviews.find((r) => r._id.equals(targetId))!;
      return { id: targetId.toHexString(), value, likes, dislikes };
    }),
  };
}

/** Account → Reviews & questions: 20 posts a page (PRD §14.6). */
export const MY_POSTS_PER_PAGE = 20;

/** How many reviews and questions the person wrote, whatever their status. */
export async function myPostCounts(
  userId: Types.ObjectId,
): Promise<MyPostCounts> {
  const [reviews, questions] = await Promise.all([
    Review.countDocuments({ userId }),
    Question.countDocuments({ userId }),
  ]);
  return { reviews, questions };
}

/** `meta` of `GET /me/reviews` and `GET /me/questions`. */
export const myPostsMeta = (
  page: number,
  total: number,
  counts: MyPostCounts,
) => ({
  page,
  limit: MY_POSTS_PER_PAGE,
  total,
  totalPages: Math.ceil(total / MY_POSTS_PER_PAGE),
  counts,
});

/** The products posts are on, by id; one gone since is left out. */
export async function postProducts(
  ids: Types.ObjectId[],
  locale: Locale,
): Promise<Map<string, PostProduct>> {
  const products = await Product.find({ _id: trusted({ $in: ids }) })
    .select("title slug images")
    .lean();
  return new Map(
    products.map((p) => [
      String(p._id),
      {
        id: p._id.toHexString(),
        slug: p.slug,
        title: localize(p.title, locale),
        image: p.images[0]?.url ?? null,
      },
    ]),
  );
}

/** One page of the caller's own reviews, the newest first, in every status
 * with the admin's reason (PRD §4.15.1). */
export async function listMyReviews(
  userId: Types.ObjectId,
  page: number,
  locale: Locale,
) {
  const [found, counts] = await Promise.all([
    Review.find({ userId })
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * MY_POSTS_PER_PAGE)
      .limit(MY_POSTS_PER_PAGE)
      .lean(),
    myPostCounts(userId),
  ]);
  const productOf = await postProducts(
    found.map((r) => r.productId),
    locale,
  );
  return {
    data: found.flatMap((r): PublicMyReview[] => {
      const product = productOf.get(String(r.productId));
      if (!product) return [];
      return [
        {
          ...written(r, locale),
          status: r.status,
          reason: r.reason ?? null,
          isBuyer: r.isBuyer,
          variantLabel: r.variantLabel ?? "",
          likes: r.likes,
          dislikes: r.dislikes,
          createdAt: r.createdAt.toISOString(),
          product,
        },
      ];
    }),
    meta: myPostsMeta(page, counts.reviews, counts),
  };
}

/** After a review was approved, or an approved one changed or left: the
 * product's rating and, for a buyer's, the store's (PRD §4.15), and later its
 * AI summary (§4.15.2). */
export async function refreshRatings(
  { productId, storeId }: Pick<ReviewFields, "productId" | "storeId">,
  session: ClientSession,
): Promise<void> {
  await refreshRating(productId, session);
  afterCommit(session, "review summary", () => scheduleSummary(productId));
  if (!storeId) return;
  const rated = await Review.find({
    storeId,
    isBuyer: true,
    status: "approved",
  })
    .select("rating")
    .session(session)
    .lean();
  await Store.updateOne(
    { _id: storeId },
    { $set: { rating: { avg: averageOf(rated), count: rated.length } } },
    { session },
  );
}

/** Writes the caller's review of a product, or changes it. Either way it waits
 * for an admin (PRD §4.15.1): one that was public leaves the ratings. An
 * admin's goes live at once. */
export async function saveReview(
  user: { _id: Types.ObjectId; role: string },
  id: string,
  { store: slug, ...fields }: PostReviewBody,
): Promise<{ id: string; status: "pending" | "approved"; created: boolean }> {
  const userId = user._id;
  const admin = user.role === "admin";
  const productId = new Types.ObjectId(id);
  if (!(await Product.exists({ _id: productId, status: "approved" }))) {
    throw new NotFoundError("Product not found");
  }
  const received = await deliveredItems(userId, { productId });
  // Bought in two stores: the one whose page it is written on.
  const store = slug && received.length > 1 ? await activeStore(slug) : null;
  const bought =
    received.find((i) => store && i.storeId.equals(store._id)) ?? received[0];
  const buyer = bought && {
    isBuyer: true,
    storeId: bought.storeId,
    variantLabel: bought.variantLabel,
  };
  const already = () =>
    new ConflictError("CONFLICT", "You already reviewed this product");
  let saved: { id: string; status: "pending"; created: boolean };
  try {
    saved = await inTransaction(async (session) => {
      const own = await Review.findOne({ productId, userId }).session(session);
      if (!own) {
        const [review] = await Review.create(
          [{ ...fields, ...buyer, productId, userId }],
          { session },
        );
        afterCommit(session, "review translation", () =>
          translatePost("review", review!._id),
        );
        if (!admin) {
          afterCommit(session, "auto-process", () =>
            scheduleAuto("review", review!._id),
          );
        }
        return { id: review!.id, status: "pending" as const, created: true };
      }
      // A store's page only offers what has no review: its list was old.
      if (slug) throw already();
      const wasPublic = own.status === "approved";
      own.set({
        ...fields,
        recommend: fields.recommend,
        status: "pending",
        reason: undefined,
        // Translated again once saved; until then it reads as written.
        lang: undefined,
        translations: undefined,
        // The store it was written for stays.
        ...(!own.isBuyer && buyer),
      });
      await own.save({ session });
      afterCommit(session, "review translation", () =>
        translatePost("review", own._id),
      );
      if (!admin) {
        afterCommit(session, "auto-process", () =>
          scheduleAuto("review", own._id),
        );
      }
      if (wasPublic) await refreshRatings(own, session);
      return { id: own.id, status: "pending" as const, created: false };
    });
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    throw already();
  }
  if (!admin) return saved;
  const reviewId = new Types.ObjectId(saved.id);
  return { ...saved, status: await approveOwn("review", reviewId, userId) };
}

/** Deletes the caller's review with its votes; without one, nothing. */
export async function deleteReview(
  userId: Types.ObjectId,
  id: string,
): Promise<void> {
  await inTransaction(async (session) => {
    const own = await Review.findOneAndDelete(
      { productId: new Types.ObjectId(id), userId },
      { session },
    ).lean();
    if (!own) return;
    await Vote.deleteMany(
      { targetType: "review", targetId: own._id },
      { session },
    );
    if (own.status === "approved") await refreshRatings(own, session);
  });
}
