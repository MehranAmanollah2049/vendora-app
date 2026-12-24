// Makes a waiting question or answer public and tells the people it concerns
// (PRD §4.15.1). The admin's queue (10E) and auto-process (11) call these.
import { trusted, type Types } from "mongoose";

import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import { realtime } from "../../lib/drivers/realtime.js";
import { AppError, NotFoundError } from "../../lib/errors.js";
import { Offer } from "../catalog/offer.model.js";
import { Product } from "../catalog/product.model.js";
import { notify } from "../notifications/notification.service.js";
import type { NotificationContent } from "../notifications/notification.types.js";
import { userChannel } from "../realtime/realtime.service.js";
import { Store } from "../stores/store.model.js";
import { Answer } from "./answer.model.js";
import { Question } from "./question.model.js";
import { authorsOf, refreshAnswerCount } from "./question.service.js";

/** Who approves: an admin, or auto-process (11A). */
export type DecidedBy = Types.ObjectId | "auto";
const approve = (by: DecidedBy) => ({
  $set: { status: "approved" as const, decidedBy: by, decidedAt: new Date() },
});

/** The author's open pages show the decision live, even with that
 * notification category off (PRD §4.13). */
export const postDecided = (
  userId: Types.ObjectId,
  type: "review" | "question" | "answer",
  id: Types.ObjectId,
) =>
  realtime().publish(userChannel(userId), "post.updated", {
    type,
    id: id.toHexString(),
  });

/** Tells them all something about a product, with a link to its page. */
export async function tell(
  productId: Types.ObjectId,
  news: (
    product: string,
  ) => { to: Types.ObjectId; content: NotificationContent }[],
): Promise<void> {
  const product = await Product.findById(productId).select("title slug").lean();
  if (!product) return;
  const link = `/p/${productId.toHexString()}/${product.slug}`;
  await Promise.all(
    news(product.title.en).map(({ to, content }) =>
      notify(to, { ...content, link }),
    ),
  );
}

/** The owners of the active stores that sell a product. */
async function sellersOf(productId: Types.ObjectId): Promise<Types.ObjectId[]> {
  const storeIds = await Offer.distinct("storeId", {
    productId,
    status: "active",
  });
  const stores = await Store.find({
    _id: trusted({ $in: storeIds }),
    status: "active",
  })
    .select("ownerId")
    .lean();
  // Vendora itself has no owner.
  return stores.flatMap((s) => s.ownerId ?? []);
}

/** Only a waiting post can be approved: the second of two is refused. */
async function refuse(exists: unknown): Promise<never> {
  if (!(await exists)) throw new NotFoundError();
  throw new AppError(409, "INVALID_TRANSITION", "It is not waiting");
}

/** The author and the product's sellers hear about it. */
export async function approveQuestion(
  id: Types.ObjectId,
  by: DecidedBy,
): Promise<void> {
  await inTransaction(async (session) => {
    const question = await Question.findOneAndUpdate(
      { _id: id, status: "pending" },
      approve(by),
      { session },
    ).lean();
    if (!question) return refuse(Question.exists({ _id: id }));
    const { productId, userId } = question;
    afterCommit(session, "post event", () =>
      postDecided(userId, "question", id),
    );
    afterCommit(session, "question approved", async () => {
      const sellers = await sellersOf(productId);
      await tell(productId, (product) => [
        {
          to: userId,
          content: {
            category: "qa",
            type: "question.approved",
            params: { product },
          },
        },
        ...sellers
          .filter((seller) => !seller.equals(userId))
          .map((to) => ({
            to,
            content: {
              category: "seller" as const,
              type: "question.created" as const,
              params: { product },
            },
          })),
      ]);
    });
  });
}

/** Its author, the question's author and the others who answered it hear
 * about it. */
export async function approveAnswer(
  id: Types.ObjectId,
  by: DecidedBy,
): Promise<void> {
  await inTransaction(async (session) => {
    const answer = await Answer.findOneAndUpdate(
      { _id: id, status: "pending" },
      approve(by),
      { session },
    ).lean();
    if (!answer) return refuse(Answer.exists({ _id: id }));
    await refreshAnswerCount(answer.questionId, session);
    const question = await Question.findById(answer.questionId)
      .session(session)
      .lean();
    if (!question) throw new NotFoundError("Question not found");
    const others = await Answer.distinct("userId", {
      questionId: answer.questionId,
      status: "approved",
      userId: trusted({ $nin: [answer.userId, question.userId] }),
    }).session(session);
    afterCommit(session, "post event", () =>
      postDecided(answer.userId, "answer", id),
    );
    afterCommit(session, "answer approved", async () => {
      const { author } = (await authorsOf([answer]))(answer);
      await tell(question.productId, (product) => [
        {
          to: answer.userId,
          content: {
            category: "qa",
            type: "answer.approved",
            params: { product },
          },
        },
        ...(question.userId.equals(answer.userId)
          ? []
          : [
              {
                to: question.userId,
                content: {
                  category: "qa" as const,
                  type: "answer.created" as const,
                  params: { author, product },
                },
              },
            ]),
        ...others.map((to) => ({
          to,
          content: {
            category: "qa" as const,
            type: "answer.added" as const,
            params: { product },
          },
        })),
      ]);
    });
  });
}
