import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import {
  getSettingsController,
  listNotificationsController,
  markAllReadController,
  markReadController,
  unreadCountController,
  updateSettingsController,
} from "./notification.controller.js";
import {
  listNotificationsQuery,
  notificationParams,
  notificationSettingsBody,
} from "./notification.schemas.js";

export const notificationRoutes = Router();

notificationRoutes.use("/notifications", noStore, authenticate);

notificationRoutes.get(
  "/notifications",
  validate({ query: listNotificationsQuery }),
  listNotificationsController,
);
notificationRoutes.get("/notifications/unread-count", unreadCountController);
notificationRoutes.get("/notifications/settings", getSettingsController);
notificationRoutes.put(
  "/notifications/settings",
  validate({ body: notificationSettingsBody }),
  updateSettingsController,
);
notificationRoutes.post("/notifications/read-all", markAllReadController);
notificationRoutes.post(
  "/notifications/:id/read",
  validate({ params: notificationParams }),
  markReadController,
);
