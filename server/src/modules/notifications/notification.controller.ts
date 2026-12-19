import type { RequestHandler } from "express";

import { authOf } from "../../middleware/authenticate.js";
import type {
  ListNotificationsQuery,
  NotificationParams,
} from "./notification.schemas.js";
import {
  countUnread,
  listNotifications,
  markAllRead,
  markRead,
} from "./notification.service.js";

export const listNotificationsController: RequestHandler = async (req, res) => {
  const { unread, cursor, limit } =
    req.query as unknown as ListNotificationsQuery;
  const { items, nextCursor } = await listNotifications(authOf(req).user._id, {
    unread: unread !== undefined,
    cursor,
    limit,
  });
  res.json({ data: items, meta: { nextCursor } });
};

export const unreadCountController: RequestHandler = async (req, res) => {
  res.json({ data: { count: await countUnread(authOf(req).user._id) } });
};

export const markReadController: RequestHandler = async (req, res) => {
  await markRead(authOf(req).user._id, (req.params as NotificationParams).id);
  res.status(204).end();
};

export const markAllReadController: RequestHandler = async (req, res) => {
  await markAllRead(authOf(req).user._id);
  res.status(204).end();
};
