import type {
  Original,
  PostProduct,
  PostStatus,
  ReviewVote,
} from "~/modules/reviews/types";

// Written from PRD §7.3, the text in the page's language.

/** A seller answers as their store, an admin as Vendora. */
export type AnswerBadge = "admin" | "seller" | "buyer" | null;

export type Answer = {
  id: string;
  body: string;
  original: Original<{ body: string }>;
  author: string;
  /** Their profile photo, or the store's logo; `null`: initials. */
  authorPhoto: string | null;
  badge: AnswerBadge;
  likes: number;
  dislikes: number;
  createdAt: string;
};

export type Question = {
  id: string;
  body: string;
  original: Original<{ body: string }>;
  author: string;
  /** Their profile photo, or the store's logo; `null`: initials. */
  authorPhoto: string | null;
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
  questions: (Pick<Question, "id" | "body" | "original"> & OwnStatus)[];
  answers: (Pick<
    Answer,
    "id" | "body" | "original" | "author" | "authorPhoto" | "badge"
  > & {
    questionId: string;
  } & OwnStatus)[];
  votes: ReviewVote[];
};

/** `GET /me/questions`: one of the person's questions, whatever its status,
 * with its most helpful public answer. */
export type MyQuestion = Pick<
  Question,
  | "id"
  | "body"
  | "original"
  | "likes"
  | "dislikes"
  | "createdAt"
  | "answerCount"
> & {
  status: PostStatus;
  reason: string | null;
  answer: Answer | null;
  product: PostProduct;
};
