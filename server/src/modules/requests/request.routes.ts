import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import {
  cancelRequestController,
  myRequestsController,
  sendRequestController,
} from "./request.controller.js";
import { requestBody, requestParams } from "./request.schemas.js";

export const requestRoutes = Router();

requestRoutes.use("/requests", noStore, authenticate);

requestRoutes.get("/requests/me", myRequestsController);
requestRoutes.post(
  "/requests",
  validate({ body: requestBody }),
  sendRequestController,
);
requestRoutes.post(
  "/requests/:id/cancel",
  validate({ params: requestParams }),
  cancelRequestController,
);
