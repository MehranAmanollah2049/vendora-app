import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import {
  answerQuestionController,
  askQuestionController,
  deleteAnswerController,
  deleteQuestionController,
  listAnswersController,
  listQuestionsController,
  myQuestionsController,
  ownQuestionsController,
} from "./question.controller.js";
import {
  idParams,
  listAnswersQuery,
  listQuestionsQuery,
  postAnswerBody,
  postQuestionBody,
} from "./question.schemas.js";
import { myPostsQuery } from "../reviews/review.schemas.js";

export const questionRoutes = Router();

questionRoutes.get(
  "/me/questions",
  noStore,
  authenticate,
  validate({ query: myPostsQuery }),
  myQuestionsController,
);
// Not cached: who deletes their public post sees it gone at once.
questionRoutes
  .route("/products/:id/questions")
  .all(noStore)
  .get(
    validate({ params: idParams, query: listQuestionsQuery }),
    listQuestionsController,
  )
  .post(
    authenticate,
    validate({ params: idParams, body: postQuestionBody }),
    askQuestionController,
  );
questionRoutes.get(
  "/products/:id/questions/me",
  noStore,
  authenticate,
  validate({ params: idParams }),
  ownQuestionsController,
);
questionRoutes
  .route("/questions/:id/answers")
  .all(noStore)
  .get(
    validate({ params: idParams, query: listAnswersQuery }),
    listAnswersController,
  )
  .post(
    authenticate,
    validate({ params: idParams, body: postAnswerBody }),
    answerQuestionController,
  );
questionRoutes.delete(
  "/questions/:id",
  noStore,
  authenticate,
  validate({ params: idParams }),
  deleteQuestionController,
);
questionRoutes.delete(
  "/answers/:id",
  noStore,
  authenticate,
  validate({ params: idParams }),
  deleteAnswerController,
);
