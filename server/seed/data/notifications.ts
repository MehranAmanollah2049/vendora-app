// Notifications (PRD §3.19) for what the seed already holds: each buyer's
// published reviews and the answers to their questions, from the last 30 days.
import { Types } from "mongoose";

import type { NotificationContent } from "../../src/modules/notifications/notification.types.js";
import type { SeedContext } from "../context.js";
import { DAY, oid } from "../ids.js";
import type { AnswerDoc, QuestionDoc, ReviewDoc } from "./community.js";
import type { ProductDoc } from "./products.js";
import type { StoreDoc } from "./stores.js";
import type { UserDoc } from "./users.js";

/** The newest ones of each person stay unread. */
const UNREAD = 2;

export type NotificationDoc = NotificationContent & {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  link: string;
  readAt: Date | null;
  createdAt: Date;
};

/** A fixed id that starts with the time, as the list sorts by id. */
function timedId(key: string, at: Date): Types.ObjectId {
  const seconds = Math.floor(at.getTime() / 1000).toString(16);
  return new Types.ObjectId(
    seconds.padStart(8, "0") + oid(key).toHexString().slice(8),
  );
}

export function buildNotifications(
  ctx: SeedContext,
  {
    products,
    users,
    stores,
    reviews,
    questions,
    answers,
  }: {
    products: ProductDoc[];
    users: UserDoc[];
    stores: StoreDoc[];
    reviews: ReviewDoc[];
    questions: QuestionDoc[];
    answers: AnswerDoc[];
  },
): NotificationDoc[] {
  const product = new Map(products.map((p) => [String(p._id), p]));
  const question = new Map(questions.map((q) => [String(q._id), q]));
  const build = (
    source: { _id: Types.ObjectId; createdAt: Date },
    userId: Types.ObjectId,
    productId: Types.ObjectId,
    content: (title: string) => NotificationContent,
  ): NotificationDoc => {
    const { _id, slug, title } = product.get(String(productId))!;
    return {
      ...content(title.en),
      _id: timedId(`notification:${String(source._id)}`, source.createdAt),
      userId,
      link: `/p/${_id.toHexString()}/${slug}`,
      readAt: source.createdAt,
      createdAt: source.createdAt,
    };
  };
  const authorOf = (a: AnswerDoc) =>
    (a.badge === "seller"
      ? stores.find((s) => s.ownerId?.equals(a.userId))?.name
      : undefined) ?? users.find((u) => u._id.equals(a.userId))!.name;

  const all = [
    ...reviews
      .filter((r) => r.status === "approved")
      .map((r) =>
        build(r, r.userId, r.productId, (title) => ({
          category: "reviews",
          type: "review.approved",
          params: { product: title },
        })),
      ),
    ...answers.map((a) => {
      const q = question.get(String(a.questionId))!;
      return build(a, q.userId, q.productId, (title) => ({
        category: "qa",
        type: "answer.created",
        params: { author: authorOf(a), product: title },
      }));
    }),
  ]
    .filter((n) => ctx.now.getTime() - n.createdAt.getTime() < 30 * DAY)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

  const seen = new Map<string, number>();
  for (const n of all) {
    const count = seen.get(String(n.userId)) ?? 0;
    if (count < UNREAD) n.readAt = null;
    seen.set(String(n.userId), count + 1);
  }
  return all;
}
