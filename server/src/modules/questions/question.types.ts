import type { Original, PublicVote } from "../reviews/review.types.js";
import type { AnswerFields } from "./answer.model.js";

/** An answer on the product's page (PRD §7.3), in the page's language. */
export type PublicAnswer = {
  id: string;
  body: string;
  original: Original<{ body: string }>;
  /** "Omar F."; a seller's is the store, an admin's is Vendora. */
  author: string;
  badge: AnswerFields["badge"];
  likes: number;
  dislikes: number;
  createdAt: string;
};

/** A question with its most helpful answers. */
export type PublicQuestion = {
  id: string;
  body: string;
  original: Original<{ body: string }>;
  author: string;
  likes: number;
  dislikes: number;
  createdAt: string;
  answerCount: number;
  answers: PublicAnswer[];
  /** Where the answers after `answers` start; `null` when there are none. */
  answersCursor: string | null;
};

type OwnStatus = { status: "pending" | "approved" };

/** The caller's own posts on a product's page, public or waiting, and their
 * votes there. */
export type PublicOwnQuestions = {
  questions: (Pick<PublicQuestion, "id" | "body" | "original"> & OwnStatus)[];
  answers: (Pick<
    PublicAnswer,
    "id" | "body" | "original" | "author" | "badge"
  > & {
    questionId: string;
  } & OwnStatus)[];
  votes: PublicVote[];
};
