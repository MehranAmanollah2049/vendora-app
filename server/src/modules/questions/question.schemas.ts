import { z } from "zod";

import { cursorPattern } from "../../lib/ranked-page.js";

const id = z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id");

/** Of a product, a question or an answer. */
export const idParams = z.strictObject({ id });
export type IdParams = z.infer<typeof idParams>;

export const listQuestionsQuery = z.strictObject({
  cursor: z.string().regex(cursorPattern(1), "Bad cursor").optional(),
});
export type ListQuestionsQuery = z.infer<typeof listQuestionsQuery>;

export const listAnswersQuery = z.strictObject({
  cursor: z.string().regex(cursorPattern(2), "Bad cursor").optional(),
});
export type ListAnswersQuery = z.infer<typeof listAnswersQuery>;

/** PRD §3.16. */
export const postQuestionBody = z.strictObject({
  body: z.string().trim().min(10).max(500),
});
export const postAnswerBody = z.strictObject({
  body: z.string().trim().min(2).max(1000),
});
export type PostBody = z.infer<typeof postAnswerBody>;
