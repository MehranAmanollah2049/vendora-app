import type { Model, Types } from "mongoose";

import { inTransaction } from "../../lib/after-commit.js";
import { NotFoundError } from "../../lib/errors.js";
import { Answer } from "../questions/answer.model.js";
import { Question } from "../questions/question.model.js";
import { Review, type ReviewFields } from "./review.model.js";
import type { PublicVote } from "./review.types.js";
import { Vote, type VoteFields } from "./vote.model.js";

type Post = Pick<ReviewFields, "_id" | "status" | "likes" | "dislikes">;
const POSTS = {
  review: Review,
  question: Question,
  answer: Answer,
} as unknown as Record<VoteFields["targetType"], Model<Post>>;

/** Sets the caller's vote, or with 0 takes it back; doing it again changes
 * nothing. Only what everyone can see is voted on. */
export function setVote(
  userId: Types.ObjectId,
  targetType: VoteFields["targetType"],
  id: string,
  value: PublicVote["value"],
): Promise<PublicVote> {
  return inTransaction(async (session) => {
    const Post = POSTS[targetType];
    const post = await Post.findOne({ _id: id, status: "approved" })
      .select("_id")
      .session(session)
      .lean();
    if (!post) throw new NotFoundError("Post not found");
    const vote = { targetType, targetId: post._id, userId };
    const before = value
      ? await Vote.findOneAndUpdate(
          vote,
          { $set: { value } },
          { upsert: true, session },
        ).lean()
      : await Vote.findOneAndDelete(vote, { session }).lean();
    const was = before?.value ?? 0;
    const now = await Post.findByIdAndUpdate(
      post._id,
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
