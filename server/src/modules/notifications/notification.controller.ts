import type { RequestHandler } from "express";

import { authOf } from "../../middleware/authenticate.js";
import type {
  ListNotificationsQuery,
  NotificationParams,
  NotificationSettingsBody,
} from "./notification.schemas.js";
import {
  countUnread,
  getSettings,
  listNotifications,
  markAllRead,
  markRead,
  updateSettings,
} from "./notification.service.js";

export const listNotificationsController: RequestHandler = async (req, res) => {
  const { unread, category, cursor, page, limit } =
    req.query as unknown as ListNotificationsQuery;
  const { items, nextCursor, total } = await listNotifications(
    authOf(req).user._id,
    { unread: unread !== undefined, category, cursor, page, limit },
  );
  res.json({
    data: items,
    meta: {
      nextCursor,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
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

export const getSettingsController: RequestHandler = async (req, res) => {
  res.json({ data: await getSettings(authOf(req).user._id) });
};

export const updateSettingsController: RequestHandler = async (req, res) => {
  res.json({
    data: await updateSettings(
      authOf(req).user._id,
      req.body as NotificationSettingsBody,
    ),
  });
};
