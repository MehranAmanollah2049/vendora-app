import { model, Schema } from "mongoose";

import { NOTIFICATION_CATEGORIES } from "../users/user.types.js";
import type { NotificationFields } from "./notification.types.js";

const DAY_SECONDS = 24 * 60 * 60;

// PRD §3.19.
const notificationSchema = new Schema<NotificationFields>(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    category: { type: String, enum: NOTIFICATION_CATEGORIES, required: true },
    type: { type: String, required: true },
    params: { type: Schema.Types.Mixed, default: () => ({}) },
    link: { type: String, required: true },
    readAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, minimize: false },
);

// One person's, newest first: the list, its cursor and the unread count.
notificationSchema.index({ userId: 1, _id: -1 });
notificationSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 90 * DAY_SECONDS },
);

export const Notification = model<NotificationFields>(
  "Notification",
  notificationSchema,
);
