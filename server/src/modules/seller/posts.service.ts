// Reviews & questions in the seller panel (PRD §12.7, §4.15.1): the approved
// posts on the store's products, the store's own answers, and reports.
import { trusted, Types } from "mongoose";

import { NotFoundError } from "../../lib/errors.js";
import { localize, type Locale } from "../../lib/locale.js";
import { Offer } from "../catalog/offer.model.js";
import { Product } from "../catalog/product.model.js";
import { Answer } from "../questions/answer.model.js";
import { Question } from "../questions/question.model.js";
import { authorsOf } from "../questions/question.service.js";
import { postText } from "../reviews/post-translation.service.js";
import { Report } from "../reviews/report.model.js";
import { Review } from "../reviews/review.model.js";
import { postProducts, shortName, written } from "../reviews/review.service.js";
import { notify } from "../notifications/notification.service.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import type {
  ReportInput,
  SellerQuestionsQuery,
  SellerReviewsQuery,
} from "./seller.schemas.js";
import type {
  SellerAnswer,
  SellerPostsMeta,
  SellerQuestion,
  SellerReview,
} from "./seller.types.js";

export const POSTS_PER_PAGE = 20;
/** The store's answers that count as answering: published ones. One in
 * review keeps the question under Unanswered, shown with it (owner,
 * 2026-12-23). */
const ANSWERING = ["approved"] as const;

/** Matches `q` as typed, any case. */
export const contains = (q: string) =>
  new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

/** The approved products the store has an offer on, in any status. */
async function storeProducts(storeId: Types.ObjectId) {
  const ids = await Offer.distinct("productId", { storeId });
  return Product.find({ _id: trusted({ $in: ids }), status: "approved" })
    .select("title")
    .lean();
}

/** The store's people: a seller answers as the store. */
const storeUsers = (storeId: Types.ObjectId) =>
  User.distinct("_id", { storeId });

/** What both lists share: the products, which `product` must be one of, and
 * both tabs' counts. */
async function common(
  storeId: Types.ObjectId,
  product: string | undefined,
  locale: Locale,
) {
  const products = await storeProducts(storeId);
  const all = products.map((p) => p._id);
  if (product && !all.some((id) => id.equals(product))) {
    throw new NotFoundError("Product not found");
  }
  const users = await storeUsers(storeId);
  const answered = await Answer.distinct("questionId", {
    userId: trusted({ $in: users }),
    status: trusted({ $in: [...ANSWERING] }),
  });
  const ofStore = {
    productId: trusted({ $in: all }),
    status: "approved" as const,
  };
  const [unanswered, reviews] = await Promise.all([
    Question.countDocuments({ ...ofStore, _id: trusted({ $nin: answered }) }),
    Review.countDocuments(ofStore),
  ]);
  return {
    productIds: product ? [new Types.ObjectId(product)] : all,
    users,
    answered,
    meta: {
      counts: { unanswered, reviews },
      products: products.map((p) => ({
        id: p._id.toHexString(),
        title: localize(p.title, locale),
      })),
    },
  };
}

const paging = (page: number, total: number) => ({
  page,
  limit: POSTS_PER_PAGE,
  total,
  totalPages: Math.max(1, Math.ceil(total / POSTS_PER_PAGE)),
});

/** One page of the approved reviews of the store's products, the newest
 * first, with the rating summary over the chosen product. */
export async function listSellerReviews(
  storeId: Types.ObjectId,
  { product, stars, q, page }: SellerReviewsQuery,
  locale: Locale,
): Promise<{
  data: SellerReview[];
  meta: SellerPostsMeta & {
    summary: { avg: number; count: number; stars: Record<string, number> };
  };
}> {
  const { productIds, meta } = await common(storeId, product, locale);
  const base = {
    productId: trusted({ $in: productIds }),
    status: "approved" as const,
  };
  const filter = {
    ...base,
    ...(stars && {
      rating: stars === "5" ? 5 : trusted({ $lte: 4 }),
    }),
    ...(q && { $or: [{ title: contains(q) }, { body: contains(q) }] }),
  };
  const [found, total, perStar] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * POSTS_PER_PAGE)
      .limit(POSTS_PER_PAGE)
      .lean(),
    Review.countDocuments(filter),
    Review.aggregate<{ _id: number; count: number }>([
      { $match: base },
      { $group: { _id: "$rating", count: { $sum: 1 } } },
    ]),
  ]);
  const [productOf, users] = await Promise.all([
    postProducts(
      found.map((r) => r.productId),
      locale,
    ),
    User.find({ _id: trusted({ $in: found.map((r) => r.userId) }) })
      .select("name avatarUrl")
      .lean(),
  ]);
  const userOf = new Map(users.map((u) => [String(u._id), u]));
  const count = perStar.reduce((sum, s) => sum + s.count, 0);
  const sum = perStar.reduce((all, s) => all + s._id * s.count, 0);
  return {
    data: found.flatMap((r): SellerReview[] => {
      const product = productOf.get(String(r.productId));
      if (!product) return [];
      const user = userOf.get(String(r.userId));
      return [
        {
          ...written(r, locale),
          author: shortName(user?.name ?? ""),
          authorPhoto: user?.avatarUrl ?? null,
          isBuyer: r.isBuyer,
          variantLabel: r.variantLabel ?? "",
          likes: r.likes,
          dislikes: r.dislikes,
          createdAt: r.createdAt.toISOString(),
          product,
        },
      ];
    }),
    meta: {
      ...paging(page, total),
      ...meta,
      summary: {
        avg: Math.round((sum / (count || 1)) * 100) / 100,
        count,
        stars: Object.fromEntries(
          [5, 4, 3, 2, 1].map((n) => [
            n,
            perStar.find((s) => s._id === n)?.count ?? 0,
          ]),
        ),
      },
    },
  };
}

/** One page of the approved questions on the store's products, the newest
 * first, each with its public answers and the store's own in any status. */
export async function listSellerQuestions(
  storeId: Types.ObjectId,
  { product, filter, q, page }: SellerQuestionsQuery,
  locale: Locale,
): Promise<{ data: SellerQuestion[]; meta: SellerPostsMeta }> {
  const { productIds, users, answered, meta } = await common(
    storeId,
    product,
    locale,
  );
  const where = {
    productId: trusted({ $in: productIds }),
    status: "approved" as const,
    ...(filter !== "all" && {
      _id: trusted({ [filter === "answered" ? "$in" : "$nin"]: answered }),
    }),
    ...(q && { body: contains(q) }),
  };
  const [found, total] = await Promise.all([
    Question.find(where)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * POSTS_PER_PAGE)
      .limit(POSTS_PER_PAGE)
      .lean(),
    Question.countDocuments(where),
  ]);
  const answers = await Answer.find({
    questionId: trusted({ $in: found.map((x) => x._id) }),
    $or: [{ status: "approved" }, { userId: trusted({ $in: users }) }],
  })
    .sort({ createdAt: 1, _id: 1 })
    .lean();
  const [productOf, authorOf, askers] = await Promise.all([
    postProducts(
      found.map((x) => x.productId),
      locale,
    ),
    authorsOf(answers),
    User.find({ _id: trusted({ $in: found.map((x) => x.userId) }) })
      .select("name avatarUrl")
      .lean(),
  ]);
  const askerOf = new Map(askers.map((u) => [String(u._id), u]));
  const isMine = (id: Types.ObjectId) => users.some((u) => u.equals(id));
  return {
    data: found.flatMap((x): SellerQuestion[] => {
      const product = productOf.get(String(x.productId));
      if (!product) return [];
      return [
        {
          id: x._id.toHexString(),
          ...postText("question", { body: x.body }, x, locale),
          author: shortName(askerOf.get(String(x.userId))?.name ?? ""),
          authorPhoto: askerOf.get(String(x.userId))?.avatarUrl ?? null,
          likes: x.likes,
          dislikes: x.dislikes,
          createdAt: x.createdAt.toISOString(),
          product,
          answered: answered.some((id) => id.equals(x._id)),
          answers: answers
            .filter((a) => a.questionId.equals(x._id))
            .map((a): SellerAnswer => ({
              id: a._id.toHexString(),
              ...postText("answer", { body: a.body }, a, locale),
              ...authorOf(a),
              badge: a.badge,
              likes: a.likes,
              dislikes: a.dislikes,
              createdAt: a.createdAt.toISOString(),
              status: a.status,
              reason: a.reason ?? null,
              mine: isMine(a.userId),
            })),
        },
      ];
    }),
    meta: { ...paging(page, total), ...meta },
  };
}

/** The product a public post is on; `null` when it isn't public. */
async function productOfPost(
  type: ReportInput["targetType"],
  id: string,
): Promise<Types.ObjectId | null> {
  if (type === "review") {
    const review = await Review.findOne({ _id: id, status: "approved" })
      .select("productId")
      .lean();
    return review?.productId ?? null;
  }
  const questionId =
    type === "question"
      ? id
      : (
          await Answer.findOne({ _id: id, status: "approved" })
            .select("questionId")
            .lean()
        )?.questionId;
  if (!questionId) return null;
  const question = await Question.findOne({
    _id: questionId,
    status: "approved" as const,
  })
    .select("productId")
    .lean();
  return question?.productId ?? null;
}

/** Flags a public post on a product the store sells for the admins
 * (PRD §4.15.1); it stays up until one acts. Reporting it again while it is
 * open changes the reason. */
export async function reportPost(
  storeId: Types.ObjectId,
  userId: Types.ObjectId,
  { targetType, targetId, reason, note }: ReportInput,
): Promise<{ id: string }> {
  const productId = await productOfPost(targetType, targetId);
  const sold =
    productId &&
    (await storeProducts(storeId)).some((p) => p._id.equals(productId));
  if (!sold) throw new NotFoundError("Post not found");
  const open = {
    targetType,
    targetId: new Types.ObjectId(targetId),
    storeId,
    status: "open" as const,
  };
  const existed = await Report.exists(open);
  const report = await Report.findOneAndUpdate(
    open,
    note
      ? { $set: { userId, reason, note } }
      : { $set: { userId, reason }, $unset: { note: 1 } },
    { upsert: true, returnDocument: "after" },
  ).lean();
  // A new report reaches every admin; a changed reason doesn't again.
  if (!existed) {
    const [admins, store, product] = await Promise.all([
      User.find({ role: "admin" }).select("_id").lean(),
      Store.findById(storeId).select("name").lean(),
      Product.findById(productId).select("title").lean(),
    ]);
    await Promise.all(
      admins.map((a) =>
        notify(a._id, {
          category: "admin",
          type: "report.created",
          params: {
            store: store?.name ?? "",
            product: product?.title.en ?? "",
          },
          link: `/admin/moderation?type=${targetType}&status=approved`,
        }),
      ),
    );
  }
  return { id: report._id.toHexString() };
}
