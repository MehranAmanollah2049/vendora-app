import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import {
  clearVisitsController,
  listVisitsController,
  recordVisitController,
  removeVisitController,
} from "./visit.controller.js";
import { recordVisitBody, visitParams } from "./visit.schemas.js";

export const visitRoutes = Router();

visitRoutes.use("/visits", noStore, authenticate);

visitRoutes
  .route("/visits")
  .get(listVisitsController)
  .post(validate({ body: recordVisitBody }), recordVisitController)
  .delete(clearVisitsController);
visitRoutes.delete(
  "/visits/:productId",
  validate({ params: visitParams }),
  removeVisitController,
);
