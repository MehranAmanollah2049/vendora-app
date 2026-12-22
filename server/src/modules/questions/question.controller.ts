import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { authOf } from "../../middleware/authenticate.js";
import type {
  IdParams,
  ListAnswersQuery,
  ListQuestionsQuery,
  PostBody,
} from "./question.schemas.js";
import {
  answerQuestion,
  askQuestion,
  deleteAnswer,
  deleteQuestion,
  editPost,
  listAnswers,
  listMyQuestions,
  listQuestions,
  ownQuestions,
} from "./question.service.js";
import type { MyPostsQuery } from "../reviews/review.schemas.js";

export const listQuestionsController: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParams;
  const { cursor } = req.query as ListQuestionsQuery;
  const { items, ...meta } = await listQuestions(
    id,
    cursor,
    requestLocale(req),
  );
  res.json({ data: items, meta });
};

export const listAnswersController: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParams;
  const { cursor } = req.query as ListAnswersQuery;
  const { items, ...meta } = await listAnswers(id, cursor, requestLocale(req));
  res.json({ data: items, meta });
};

export const myQuestionsController: RequestHandler = async (req, res) => {
  const { page } = req.query as unknown as MyPostsQuery;
  res.json(
    await listMyQuestions(authOf(req).user._id, page, requestLocale(req)),
  );
};

export const ownQuestionsController: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParams;
  res.json({
    data: await ownQuestions(authOf(req).user._id, id, requestLocale(req)),
  });
};

export const askQuestionController: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParams;
  const { body } = req.body as PostBody;
  const data = await askQuestion(authOf(req).user._id, id, body);
  res.status(201).json({ data });
};

export const answerQuestionController: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParams;
  const { body } = req.body as PostBody;
  const data = await answerQuestion(authOf(req).user, id, body);
  res.status(201).json({ data });
};

/** `PATCH /questions/:id` and `PATCH /answers/:id`. */
export const editPostController =
  (kind: "question" | "answer"): RequestHandler =>
  async (req, res) => {
    const { id } = req.params as IdParams;
    const { body } = req.body as PostBody;
    res.json({ data: await editPost(authOf(req).user._id, kind, id, body) });
  };

export const deleteQuestionController: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParams;
  await deleteQuestion(authOf(req).user._id, id);
  res.status(204).end();
};

export const deleteAnswerController: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParams;
  await deleteAnswer(authOf(req).user._id, id);
  res.status(204).end();
};
