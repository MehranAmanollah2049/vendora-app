import type { Types } from "mongoose";

import { inTransaction } from "../../lib/after-commit.js";
import { NotFoundError } from "../../lib/errors.js";
import { Review } from "./review.model.js";
import type { PublicVote } from "./review.types.js";
import { Vote, type VoteFields } from "./vote.model.js";

/** Sets the caller's vote, or with 0 takes it back; doing it again changes
 * nothing. Only what everyone can see is voted on. */
export function setVote(
  userId: Types.ObjectId,
  targetType: VoteFields["targetType"],
  id: string,
  value: PublicVote["value"],
): Promise<PublicVote> {
  return inTransaction(async (session) => {
    const review = await Review.findOne({ _id: id, status: "approved" })
      .select("_id")
      .session(session)
      .lean();
    if (!review) throw new NotFoundError("Review not found");
    const vote = { targetType, targetId: review._id, userId };
    const before = value
      ? await Vote.findOneAndUpdate(
          vote,
          { $set: { value } },
          { upsert: true, session },
        ).lean()
      : await Vote.findOneAndDelete(vote, { session }).lean();
    const was = before?.value ?? 0;
    const now = await Review.findByIdAndUpdate(
      review._id,
      {
        $inc: {
          likes: Number(value === 1) - Number(was === 1),
          dislikes: Number(value === -1) - Number(was === -1),
        },
      },
      { returnDocument: "after", session, timestamps: false },
    ).lean();
    return { id, value, likes: now!.likes, dislikes: now!.dislikes };
  });
}
