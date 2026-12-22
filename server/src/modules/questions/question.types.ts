import type {
  Original,
  PostProduct,
  PublicVote,
} from "../reviews/review.types.js";
import type { AnswerFields } from "./answer.model.js";
import type { QuestionFields } from "./question.model.js";

/** An answer on the product's page (PRD §7.3), in the page's language. */
export type PublicAnswer = {
  id: string;
  body: string;
  original: Original<{ body: string }>;
  /** "Omar F."; a seller's is the store, an admin's is Vendora. */
  author: string;
  /** Their profile photo, or the store's logo; `null`: initials. */
  authorPhoto: string | null;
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
  authorPhoto: string | null;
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
    "id" | "body" | "original" | "author" | "authorPhoto" | "badge"
  > & {
    questionId: string;
  } & OwnStatus)[];
  votes: PublicVote[];
};

/** One of the caller's questions in Account → Reviews & questions (PRD §7.3),
 * whatever its status, with its most helpful public answer. */
export type PublicMyQuestion = Pick<
  PublicQuestion,
  | "id"
  | "body"
  | "original"
  | "likes"
  | "dislikes"
  | "createdAt"
  | "answerCount"
> & {
  status: QuestionFields["status"];
  /** Why it was rejected or hidden. */
  reason: string | null;
  answer: PublicAnswer | null;
  product: PostProduct;
};
