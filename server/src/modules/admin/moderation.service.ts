// Reviews & Q&A (PRD §4.15.1, §12.8): every review, question and answer waits
// for an admin before anyone else sees it; a published one can be hidden and
// shown again. Auto-process (11A) calls the same transitions with "auto".
import { trusted, Types, type ClientSession, type Model } from "mongoose";

import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import { AppError, NotFoundError } from "../../lib/errors.js";
import type { Locale } from "../../lib/locale.js";
import { scheduleAuto, waitingAt } from "../autoprocess/auto-schedule.js";
import { Product } from "../catalog/product.model.js";
import { notify } from "../notifications/notification.service.js";
import type { NotificationContent } from "../notifications/notification.types.js";
import { Answer, type AnswerFields } from "../questions/answer.model.js";
import {
  approveAnswer,
  approveQuestion,
  postDecided,
  type DecidedBy,
} from "../questions/question-approval.service.js";
import { Question, type QuestionFields } from "../questions/question.model.js";
import {
  authorsOf,
  refreshAnswerCount,
} from "../questions/question.service.js";
import { postText } from "../reviews/post-translation.service.js";
import { Report } from "../reviews/report.model.js";
import { Review, type ReviewFields } from "../reviews/review.model.js";
import {
  postProducts,
  refreshRatings,
  written,
} from "../reviews/review.service.js";
import { contains } from "../seller/posts.service.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import {
  MODERATION_TYPES,
  type ModerationItem,
  type ModerationTab,
  type ModerationType,
} from "./admin.types.js";

export const MODERATION_PER_PAGE = 20;

type Post = ReviewFields | QuestionFields | AnswerFields;
const MODELS = { review: Review, question: Question, answer: Answer };
const modelOf = (type: ModerationType) =>
  MODELS[type] as unknown as Model<Post>;

/** One filter of one kind: the oldest waiting first, the newest decided
 * first; `q` matches the text as written. `counts`: what waits, per kind. */
export async function listModeration(
  type: ModerationType,
  { status, q, page }: { status: ModerationTab; q?: string; page: number },
  locale: Locale,
): Promise<{
  data: ModerationItem[];
  total: number;
  counts: Record<ModerationType, number>;
}> {
  const model = modelOf(type);
  const filter = {
    status,
    ...(q && {
      $or: [
        { body: contains(q) },
        ...(type === "review" ? [{ title: contains(q) }] : []),
      ],
    }),
  };
  const sort = status === "pending" ? 1 : -1;
  const [found, total, waiting] = await Promise.all([
    model
      .find(filter)
      .sort({ createdAt: sort, _id: sort })
      .skip((page - 1) * MODERATION_PER_PAGE)
      .limit(MODERATION_PER_PAGE)
      .lean<Post[]>(),
    model.countDocuments(filter),
    Promise.all(
      MODERATION_TYPES.map((t) =>
        modelOf(t).countDocuments({ status: "pending" }),
      ),
    ),
  ]);
  const answers = found.filter((p): p is AnswerFields => "questionId" in p);
  const questions = await Question.find({
    _id: trusted({ $in: answers.map((a) => a.questionId) }),
  }).lean();
  const questionOf = new Map(questions.map((x) => [String(x._id), x]));
  const productIdOf = (p: Post) =>
    "questionId" in p
      ? questionOf.get(String(p.questionId))?.productId
      : p.productId;
  const ids = found.map((p) => p._id);
  const [productOf, users, reports, storeAuthor] = await Promise.all([
    postProducts(
      found.flatMap((p) => productIdOf(p) ?? []),
      locale,
    ),
    User.find({
      _id: trusted({
        $in: found.flatMap((p) => [
          p.userId,
          ...(p.decidedBy && p.decidedBy !== "auto" ? [p.decidedBy] : []),
        ]),
      }),
    })
      .select("name avatarUrl")
      .lean(),
    Report.find({
      targetType: type,
      targetId: trusted({ $in: ids }),
      status: "open",
    })
      .sort({ createdAt: 1 })
      .lean(),
    authorsOf(answers),
  ]);
  const stores = await Store.find({
    _id: trusted({ $in: reports.map((r) => r.storeId) }),
  })
    .select("name logo")
    .lean();
  const userOf = new Map(users.map((u) => [String(u._id), u]));
  const data = found.flatMap((p): ModerationItem[] => {
    const productId = productIdOf(p);
    const product = productId && productOf.get(String(productId));
    if (!product) return [];
    const user = userOf.get(String(p.userId));
    const answer = "questionId" in p ? p : null;
    // A seller answers as their store, an admin as Vendora.
    const store =
      answer && (answer.badge === "seller" || answer.badge === "admin")
        ? storeAuthor(answer)
        : null;
    const question = answer && questionOf.get(String(answer.questionId));
    const text =
      "rating" in p
        ? written(p, locale)
        : {
            ...postText(
              answer ? "answer" : "question",
              { body: p.body },
              p,
              locale,
            ),
            title: null,
            pros: [],
            cons: [],
            rating: null,
          };
    return [
      {
        id: p._id.toHexString(),
        type,
        product,
        author: store
          ? { name: store.author, avatarUrl: store.authorPhoto }
          : { name: user?.name ?? "", avatarUrl: user?.avatarUrl ?? null },
        badge: answer
          ? answer.badge
          : "isBuyer" in p && p.isBuyer
            ? "buyer"
            : null,
        rating: text.rating,
        title: text.title,
        body: text.body,
        pros: text.pros,
        cons: text.cons,
        original: text.original,
        question: question
          ? postText("question", { body: question.body }, question, locale)
          : null,
        answerCount: "answerCount" in p ? p.answerCount : null,
        status: p.status,
        reason: p.status === "pending" ? null : (p.reason ?? null),
        decided:
          p.status !== "pending" && p.decidedAt
            ? {
                by:
                  p.decidedBy === "auto"
                    ? null
                    : (userOf.get(String(p.decidedBy))?.name ?? null),
                at: p.decidedAt.toISOString(),
              }
            : null,
        reports: reports
          .filter((r) => r.targetId.equals(p._id))
          .map((r) => {
            const s = stores.find((x) => x._id.equals(r.storeId));
            return {
              id: r._id.toHexString(),
              store: { name: s?.name ?? "", logo: s?.logo ?? null },
              reason: r.reason,
              note: r.note ?? null,
              createdAt: r.createdAt.toISOString(),
            };
          }),
        createdAt: p.createdAt.toISOString(),
        autoAt: waitingAt(p),
      },
    ];
  });
  return {
    data,
    total,
    counts: Object.fromEntries(
      MODERATION_TYPES.map((t, i) => [t, waiting[i]!]),
    ) as Record<ModerationType, number>,
  };
}

const refuse = () =>
  new AppError(409, "INVALID_TRANSITION", "This post changed meanwhile");

/**
 * Moves a post from one of `from` to `set.status` in one conditional update,
 * then puts the ratings (a review) or the answer count (an answer) right,
 * and closes its open reports when it leaves the page. Its author hears
 * `tell`, with the post's product.
 */
async function move(
  type: ModerationType,
  id: string,
  from: ModerationTab[],
  set: Record<string, unknown>,
  tell?: (product: {
    id: string;
    slug: string;
    title: string;
  }) => NotificationContent & {
    link?: string;
  },
): Promise<void> {
  const model = modelOf(type);
  if (!(await model.exists({ _id: id }))) throw new NotFoundError();
  await inTransaction(async (session) => {
    const before = await model
      .findOneAndUpdate({ _id: id, status: trusted({ $in: from }) }, set, {
        session,
        returnDocument: "before",
      })
      .lean<Post>();
    if (!before) throw refuse();
    afterCommit(session, "post event", () =>
      postDecided(before.userId, type, before._id),
    );
    const to = set.$set && (set.$set as { status: ModerationTab }).status;
    // It was public, or is now: what counts it changes.
    if (before.status === "approved" || to === "approved") {
      await refresh(before, session);
    }
    if (to === "hidden" || to === "rejected") {
      await Report.updateMany(
        { targetType: type, targetId: before._id, status: "open" },
        { $set: { status: "closed" } },
        { session },
      );
    }
    if (!tell) return;
    const productId =
      "questionId" in before
        ? (await Question.findById(before.questionId).session(session).lean())
            ?.productId
        : before.productId;
    afterCommit(session, `${type} decided`, async () => {
      const product =
        productId &&
        (await Product.findById(productId).select("title slug").lean());
      if (!product) return;
      const id = product._id.toHexString();
      const content = tell({ id, slug: product.slug, title: product.title.en });
      await notify(before.userId, {
        ...content,
        link: content.link ?? `/p/${id}/${product.slug}`,
      });
    });
  });
}

async function refresh(post: Post, session: ClientSession): Promise<void> {
  if ("rating" in post) await refreshRatings(post, session);
  else if ("questionId" in post) {
    await refreshAnswerCount(post.questionId, session);
  }
}

/** Where its author reads the reason: their Reviews & questions (an answer
 * isn't listed there, so its product page). */
const ownPage = (type: ModerationType) =>
  type === "review"
    ? "/account/reviews"
    : type === "question"
      ? "/account/reviews?tab=questions"
      : undefined;
const categoryOf = (type: ModerationType) =>
  type === "review" ? ("reviews" as const) : ("qa" as const);

const decision = (by: DecidedBy) => ({ decidedBy: by, decidedAt: new Date() });

/** Publishes a waiting post; its author (and for questions and answers the
 * people they concern) hear about it. */
export async function approvePost(
  type: ModerationType,
  id: string,
  by: DecidedBy,
): Promise<void> {
  if (type === "question") return approveQuestion(oid(id), by);
  if (type === "answer") return approveAnswer(oid(id), by);
  await move(
    type,
    id,
    ["pending"],
    { $set: { status: "approved", ...decision(by) } },
    (product) => ({
      category: "reviews",
      type: "review.approved",
      params: { product: product.title },
    }),
  );
}

/** Turns a waiting post down with the reason its author reads. */
export async function rejectPost(
  type: ModerationType,
  id: string,
  reason: string,
  by: DecidedBy,
): Promise<void> {
  await move(
    type,
    id,
    ["pending"],
    { $set: { status: "rejected", reason, ...decision(by) } },
    (product) =>
      ({
        category: categoryOf(type),
        type: `${type}.rejected`,
        params: { product: product.title, reason },
        link: ownPage(type),
      }) as NotificationContent,
  );
}

/** Takes a published post off the page, with a reason; its open reports
 * are dealt with. */
export async function hidePost(
  type: ModerationType,
  id: string,
  reason: string,
  by: Types.ObjectId,
): Promise<void> {
  await move(
    type,
    id,
    ["approved"],
    { $set: { status: "hidden", reason, ...decision(by) } },
    (product) =>
      ({
        category: categoryOf(type),
        type: `${type}.hidden`,
        params: { product: product.title, reason },
        link: ownPage(type),
      }) as NotificationContent,
  );
}

/** Puts a hidden post back on the page; a review's author hears it. */
export async function showPost(
  type: ModerationType,
  id: string,
  by: Types.ObjectId,
): Promise<void> {
  await move(
    type,
    id,
    ["hidden"],
    { $set: { status: "approved", ...decision(by) }, $unset: { reason: 1 } },
    type === "review"
      ? (product) => ({
          category: "reviews",
          type: "review.shown",
          params: { product: product.title },
        })
      : undefined,
  );
}

/**
 * Undo of an approval or a rejection: it waits again.
 * shortcut: the author's notification stays, as for products (10C).
 */
export async function reopenPost(
  type: ModerationType,
  id: string,
): Promise<void> {
  await move(type, id, ["approved", "rejected"], {
    $set: { status: "pending" },
    $unset: { reason: 1, decidedBy: 1, decidedAt: 1 },
  });
  await scheduleAuto(type, oid(id));
}

const oid = (id: string) => new Types.ObjectId(id);
