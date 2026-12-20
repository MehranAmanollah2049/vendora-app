import type { ReviewVote } from "~/modules/reviews/types";

// Written from PRD §7.3.

/** A seller answers as their store, an admin as Vendora. */
export type AnswerBadge = "admin" | "seller" | "buyer" | null;

export type Answer = {
  id: string;
  body: string;
  author: string;
  badge: AnswerBadge;
  likes: number;
  dislikes: number;
  createdAt: string;
};

export type Question = {
  id: string;
  body: string;
  author: string;
  likes: number;
  dislikes: number;
  createdAt: string;
  /** Public answers. */
  answerCount: number;
  /** The most helpful ones. */
  answers: Answer[];
  /** Where the next answers start; `null`: none. */
  answersCursor: string | null;
};

export type QuestionsMeta = { nextCursor: string | null; total: number };

type OwnStatus = { status: "pending" | "approved" };

/** `GET /products/:id/questions/me`: the person's posts there, public or
 * waiting, and their votes. */
export type OwnQuestions = {
  questions: ({ id: string; body: string } & OwnStatus)[];
  answers: (Pick<Answer, "id" | "body" | "author" | "badge"> & {
    questionId: string;
  } & OwnStatus)[];
  votes: ReviewVote[];
};
