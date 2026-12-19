import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import {
  listNotificationsController,
  markAllReadController,
  markReadController,
  unreadCountController,
} from "./notification.controller.js";
import {
  listNotificationsQuery,
  notificationParams,
} from "./notification.schemas.js";

export const notificationRoutes = Router();

notificationRoutes.use("/notifications", noStore, authenticate);

notificationRoutes.get(
  "/notifications",
  validate({ query: listNotificationsQuery }),
  listNotificationsController,
);
notificationRoutes.get("/notifications/unread-count", unreadCountController);
notificationRoutes.post("/notifications/read-all", markAllReadController);
notificationRoutes.post(
  "/notifications/:id/read",
  validate({ params: notificationParams }),
  markReadController,
);
