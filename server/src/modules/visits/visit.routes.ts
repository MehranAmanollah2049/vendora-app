import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import {
  listVisitsController,
  recordVisitController,
} from "./visit.controller.js";
import { recordVisitBody } from "./visit.schemas.js";

export const visitRoutes = Router();

visitRoutes.use("/visits", noStore, authenticate);

visitRoutes.get("/visits", listVisitsController);
visitRoutes.post(
  "/visits",
  validate({ body: recordVisitBody }),
  recordVisitController,
);
