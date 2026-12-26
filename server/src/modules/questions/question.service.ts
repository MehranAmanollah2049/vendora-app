import { trusted, Types, type ClientSession } from "mongoose";

import { inTransaction } from "../../lib/after-commit.js";
import { afterResponse } from "../../lib/after-response.js";
import { NotFoundError } from "../../lib/errors.js";
import type { Locale } from "../../lib/locale.js";
import { pageOf, rankItems } from "../../lib/ranked-page.js";
import { startApproval } from "../autoprocess/autoprocess.service.js";
import { Offer } from "../catalog/offer.model.js";
import { Product } from "../catalog/product.model.js";
import { deliveredItems } from "../orders/delivered-items.service.js";
import {
  postText,
  translatePost,
} from "../reviews/post-translation.service.js";
import {
  MY_POSTS_PER_PAGE,
  myPostCounts,
  myPostsMeta,
  postProducts,
  shortName,
} from "../reviews/review.service.js";
import { Vote } from "../reviews/vote.model.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import type { UserFields } from "../users/user.types.js";
import { Answer, type AnswerFields } from "./answer.model.js";
import { Question, type QuestionFields } from "./question.model.js";
import type {
  PublicMyQuestion,
  PublicAnswer,
  PublicOwnQuestions,
  PublicQuestion,
} from "./question.types.js";

const QUESTIONS = 2;
/** Shown with their question; the next pages are longer. */
const FIRST_ANSWERS = 2;
const ANSWERS = 5;

type Post = Pick<AnswerFields, "userId"> & { badge?: AnswerFields["badge"] };

/** Whose name is on each post: a seller answers as their store, an admin as
 * Vendora, anyone else is "Omar F.". */
/** Who wrote a post, as shown on it: name and photo (a store's logo for a
 * seller or admin answer). */
export type Author = { author: string; authorPhoto: string | null };

export async function authorsOf(posts: Post[]): Promise<(p: Post) => Author> {
  const users = await User.find({
    _id: trusted({ $in: posts.map((p) => p.userId) }),
  })
    .select("name storeId avatarUrl")
    .lean();
  const stores = await Store.find({
    $or: [
      { _id: trusted({ $in: users.flatMap((u) => u.storeId ?? []) }) },
      { isPlatform: true },
    ],
  })
    .select("name isPlatform logo")
    .lean();
  const userOf = new Map(users.map((u) => [String(u._id), u]));
  return ({ userId, badge }) => {
    const user = userOf.get(String(userId));
    const store =
      badge === "admin"
        ? stores.find((s) => s.isPlatform)
        : badge === "seller"
          ? stores.find((s) => user?.storeId?.equals(s._id))
          : undefined;
    return store
      ? { author: store.name, authorPhoto: store.logo ?? null }
      : {
          author: shortName(user?.name ?? ""),
          authorPhoto: user?.avatarUrl ?? null,
        };
  };
}

/** The text, in `locale` (PRD §4.15.3). */
const textIn = (p: QuestionFields | AnswerFields, locale: Locale) =>
  postText(
    "questionId" in p ? "answer" : "question",
    { body: p.body },
    p,
    locale,
  );

const publicPost = (p: QuestionFields | AnswerFields, locale: Locale) => ({
  id: p._id.toHexString(),
  ...textIn(p, locale),
  likes: p.likes,
  dislikes: p.dislikes,
  createdAt: p.createdAt.toISOString(),
});

/** The most helpful first, then in the order they were written. */
const rankAnswers = (answers: AnswerFields[]) =>
  rankItems(answers, (a) => [
    a.dislikes - a.likes,
    a.createdAt.getTime(),
    a._id.toHexString(),
  ]);

async function assertProduct(productId: Types.ObjectId): Promise<void> {
  if (!(await Product.exists({ _id: productId, status: "approved" }))) {
    throw new NotFoundError("Product not found");
  }
}

/** A question everyone can see, on a product everyone can see. */
async function publicQuestion(id: string) {
  const question = await Question.findOne({
    _id: id,
    status: "approved",
  }).lean();
  if (!question) throw new NotFoundError("Question not found");
  await assertProduct(question.productId);
  return question;
}

/** One page of a product's public questions (PRD §4.16), the newest first,
 * each with its first answers. */
export async function listQuestions(
  id: string,
  cursor: string | undefined,
  locale: Locale,
) {
  const productId = new Types.ObjectId(id);
  await assertProduct(productId);
  const [ms, lastId] = cursor?.split("_") ?? [];
  const at = new Date(Number(ms));
  const [found, total] = await Promise.all([
    Question.find({
      productId,
      status: "approved",
      ...(lastId && {
        $or: [
          { createdAt: trusted({ $lt: at }) },
          { createdAt: at, _id: trusted({ $lt: new Types.ObjectId(lastId) }) },
        ],
      }),
    })
      .sort({ createdAt: -1, _id: -1 })
      .limit(QUESTIONS + 1)
      .lean(),
    Question.countDocuments({ productId, status: "approved" }),
  ]);
  const shown = found.slice(0, QUESTIONS);
  const last = shown.at(-1);
  const answers = await Answer.find({
    questionId: trusted({ $in: shown.map((q) => q._id) }),
    status: "approved",
  }).lean();
  const threads = shown.map((question) => ({
    question,
    page: pageOf(
      rankAnswers(answers.filter((a) => a.questionId.equals(question._id))),
      undefined,
      FIRST_ANSWERS,
    ),
  }));
  const authorOf = await authorsOf(
    threads.flatMap(({ question, page }) => [question, ...page.items]),
  );
  return {
    items: threads.map(({ question, page }): PublicQuestion => ({
      ...publicPost(question, locale),
      ...authorOf(question),
      answerCount: question.answerCount,
      answers: page.items.map((a) => publicAnswer(a, authorOf, locale)),
      answersCursor: page.nextCursor,
    })),
    nextCursor:
      last && found.length > QUESTIONS
        ? `${last.createdAt.getTime()}_${last._id.toHexString()}`
        : null,
    total,
  };
}

const publicAnswer = (
  a: AnswerFields,
  authorOf: (p: Post) => Author,
  locale: Locale,
): PublicAnswer => ({
  ...publicPost(a, locale),
  ...authorOf(a),
  badge: a.badge,
});

/** One page of the caller's own questions, the newest first, in every status
 * with the admin's reason (PRD §4.15.1), each with its most helpful answer. */
export async function listMyQuestions(
  userId: Types.ObjectId,
  page: number,
  locale: Locale,
) {
  const [found, counts] = await Promise.all([
    Question.find({ userId })
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * MY_POSTS_PER_PAGE)
      .limit(MY_POSTS_PER_PAGE)
      .lean(),
    myPostCounts(userId),
  ]);
  const [productOf, answers] = await Promise.all([
    postProducts(
      found.map((q) => q.productId),
      locale,
    ),
    Answer.find({
      questionId: trusted({ $in: found.map((q) => q._id) }),
      status: "approved",
    }).lean(),
  ]);
  const best = found.map(
    (q) =>
      rankAnswers(answers.filter((a) => a.questionId.equals(q._id)))[0]?.item,
  );
  const authorOf = await authorsOf(best.flatMap((a) => a ?? []));
  return {
    data: found.flatMap((q, i): PublicMyQuestion[] => {
      const product = productOf.get(String(q.productId));
      if (!product) return [];
      const answer = best[i];
      return [
        {
          ...publicPost(q, locale),
          answerCount: q.answerCount,
          status: q.status,
          reason: q.reason ?? null,
          answer: answer ? publicAnswer(answer, authorOf, locale) : null,
          product,
        },
      ];
    }),
    meta: myPostsMeta(page, counts.questions, counts),
  };
}

/** The next answers of a question.
 * shortcut: all of them are ranked in memory for each page; rank in the
 * database when a question has thousands. */
export async function listAnswers(
  id: string,
  cursor: string | undefined,
  locale: Locale,
) {
  const question = await publicQuestion(id);
  const answers = await Answer.find({
    questionId: question._id,
    status: "approved",
  }).lean();
  const { items, nextCursor } = pageOf(rankAnswers(answers), cursor, ANSWERS);
  const authorOf = await authorsOf(items);
  return {
    items: items.map((a) => publicAnswer(a, authorOf, locale)),
    nextCursor,
  };
}

/** What the caller has on a product's questions. Apart from the list, which
 * is the same for everyone. */
export async function ownQuestions(
  userId: Types.ObjectId,
  id: string,
  locale: Locale,
): Promise<PublicOwnQuestions> {
  const productId = new Types.ObjectId(id);
  const status = trusted({ $in: ["pending", "approved"] as const });
  const [own, asked] = await Promise.all([
    Question.find({ productId, userId, status }).sort({ createdAt: -1 }).lean(),
    Question.find({ productId, status: "approved" })
      .select("likes dislikes")
      .lean(),
  ]);
  const questionId = trusted({ $in: asked.map((q) => q._id) });
  const [answers, answered] = await Promise.all([
    Answer.find({ questionId, userId, status }).sort({ createdAt: 1 }).lean(),
    Answer.find({ questionId, status: "approved" })
      .select("likes dislikes")
      .lean(),
  ]);
  const posts = new Map(
    [...asked, ...answered].map((p) => [String(p._id), p] as const),
  );
  const [votes, authorOf] = await Promise.all([
    Vote.find({
      targetType: trusted({ $in: ["question", "answer"] as const }),
      targetId: trusted({ $in: [...posts.values()].map((p) => p._id) }),
      userId,
    }).lean(),
    authorsOf(answers),
  ]);
  const statusOf = (p: QuestionFields | AnswerFields) =>
    p.status as "pending" | "approved";
  return {
    questions: own.map((q) => ({
      id: q._id.toHexString(),
      ...textIn(q, locale),
      status: statusOf(q),
    })),
    answers: answers.map((a) => ({
      id: a._id.toHexString(),
      questionId: a.questionId.toHexString(),
      ...textIn(a, locale),
      ...authorOf(a),
      badge: a.badge,
      status: statusOf(a),
    })),
    votes: votes.map(({ targetId, value }) => {
      const { likes, dislikes } = posts.get(String(targetId))!;
      return { id: targetId.toHexString(), value, likes, dislikes };
    }),
  };
}

/** Asks about a product. It waits for an admin (PRD §4.15.1). */
export async function askQuestion(
  user: Pick<UserFields, "_id" | "role">,
  id: string,
  body: string,
): Promise<{ id: string; status: "pending" | "approved" }> {
  const productId = new Types.ObjectId(id);
  await assertProduct(productId);
  const question = await Question.create({
    productId,
    userId: user._id,
    body,
  });
  afterResponse("question translation", () =>
    translatePost("question", question._id),
  );
  return {
    id: question.id,
    status: await startApproval("question", question._id, user),
  };
}

/** Admin, then seller of this very product, then buyer of it (PRD §3.16). */
async function badgeFor(
  user: Pick<UserFields, "_id" | "role" | "storeId">,
  productId: Types.ObjectId,
): Promise<AnswerFields["badge"]> {
  if (user.role === "admin") return "admin";
  const { storeId } = user;
  if (
    storeId &&
    (await Store.exists({ _id: storeId, status: "active" })) &&
    (await Offer.exists({ storeId, productId, status: "active" }))
  ) {
    return "seller";
  }
  const received = await deliveredItems(user._id, { productId });
  return received.length > 0 ? "buyer" : null;
}

/** Answers a public question. It waits for an admin too. */
export async function answerQuestion(
  user: Pick<UserFields, "_id" | "role" | "storeId">,
  id: string,
  body: string,
): Promise<{ id: string; status: "pending" | "approved" }> {
  const question = await publicQuestion(id);
  const answer = await Answer.create({
    questionId: question._id,
    userId: user._id,
    body,
    badge: await badgeFor(user, question.productId),
  });
  afterResponse("answer translation", () =>
    translatePost("answer", answer._id),
  );
  return {
    id: answer.id,
    status: await startApproval("answer", answer._id, user),
  };
}

/** Changes the caller's question or answer. Like a new one it waits for an
 * admin (PRD §4.15.1) and is translated again; a public answer leaves its
 * question's count until then. */
export async function editPost(
  user: Pick<UserFields, "_id" | "role">,
  kind: "question" | "answer",
  id: string,
  body: string,
): Promise<{ id: string; status: "pending" | "approved" }> {
  const userId = user._id;
  const Post = (kind === "question" ? Question : Answer) as typeof Answer;
  await inTransaction(async (session) => {
    const own = await Post.findOne({ _id: id, userId }).session(session);
    if (!own) {
      throw new NotFoundError(
        kind === "question" ? "Question not found" : "Answer not found",
      );
    }
    const wasPublic = own.status === "approved";
    own.set({
      body,
      status: "pending",
      reason: undefined,
      // Translated again once saved; until then it reads as written.
      lang: undefined,
      translations: undefined,
    });
    await own.save({ session });
    if (kind === "answer" && wasPublic) {
      await refreshAnswerCount(own.questionId, session);
    }
  });
  afterResponse(`${kind} translation`, () =>
    translatePost(kind, new Types.ObjectId(id)),
  );
  return {
    id,
    status: await startApproval(kind, new Types.ObjectId(id), user),
  };
}

/** After an answer became public, or a public one left. */
export async function refreshAnswerCount(
  questionId: Types.ObjectId,
  session: ClientSession,
): Promise<void> {
  const answerCount = await Answer.countDocuments({
    questionId,
    status: "approved",
  }).session(session);
  await Question.updateOne(
    { _id: questionId },
    { $set: { answerCount } },
    { session, timestamps: false },
  );
}

/** Deletes the caller's question with its answers, and all their votes. */
export async function deleteQuestion(
  userId: Types.ObjectId,
  id: string,
): Promise<void> {
  await inTransaction(async (session) => {
    const own = await Question.findOneAndDelete(
      { _id: id, userId },
      { session },
    ).lean();
    if (!own) throw new NotFoundError("Question not found");
    const answers = await Answer.find({ questionId: own._id })
      .select("_id")
      .session(session)
      .lean();
    await Answer.deleteMany({ questionId: own._id }, { session });
    await Vote.deleteMany(
      {
        targetType: trusted({ $in: ["question", "answer"] as const }),
        targetId: trusted({ $in: [own, ...answers].map((p) => p._id) }),
      },
      { session },
    );
  });
}

/** Deletes the caller's answer with its votes. */
export async function deleteAnswer(
  userId: Types.ObjectId,
  id: string,
): Promise<void> {
  await inTransaction(async (session) => {
    const own = await Answer.findOneAndDelete(
      { _id: id, userId },
      { session },
    ).lean();
    if (!own) throw new NotFoundError("Answer not found");
    await Vote.deleteMany(
      { targetType: "answer", targetId: own._id },
      { session },
    );
    if (own.status === "approved") {
      await refreshAnswerCount(own.questionId, session);
    }
  });
}
