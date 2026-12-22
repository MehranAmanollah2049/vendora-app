import { trusted, type Types } from "mongoose";

import { realtime } from "../../lib/drivers/realtime.js";
import { NotFoundError } from "../../lib/errors.js";
import { userChannel } from "../realtime/realtime.service.js";
import { User } from "../users/user.model.js";
import { Notification } from "./notification.model.js";
import type { NotificationCategory } from "../users/user.types.js";
import type {
  NotificationContent,
  NotificationFields,
  PublicNotification,
} from "./notification.types.js";

function toPublicNotification(n: NotificationFields): PublicNotification {
  return {
    id: n._id.toHexString(),
    category: n.category,
    type: n.type,
    params: n.params,
    link: n.link,
    readAt: n.readAt?.toISOString() ?? null,
    createdAt: n.createdAt.toISOString(),
  };
}

/**
 * Tells one person something: saves the notification and announces it live.
 * Does nothing when they switched its category off (PRD §4.19). Call it
 * through `afterCommit()` when the news comes from a transaction.
 */
export async function notify(
  userId: Types.ObjectId,
  content: NotificationContent & { link: string },
): Promise<void> {
  const user = await User.findById(userId).select("notificationPrefs");
  if (!user?.notificationPrefs[content.category]) return;
  const { category, type, params, link } = content;
  const saved = await Notification.create({
    userId,
    category,
    type,
    params,
    link,
  });
  await realtime().publish(userChannel(userId), "notification.created", {
    id: saved.id,
  });
}

/** Newest first, by page (the panel) or after a cursor, the last id of the
 * page before (ids start with their creation time). `page` is ignored with a
 * cursor. */
export async function listNotifications(
  userId: Types.ObjectId,
  {
    unread,
    category,
    cursor,
    page,
    limit,
  }: {
    unread: boolean;
    category?: NotificationCategory;
    cursor?: string;
    page: number;
    limit: number;
  },
): Promise<{
  items: PublicNotification[];
  nextCursor: string | null;
  total: number;
}> {
  const filter = {
    userId,
    ...(unread && { readAt: null }),
    ...(category && { category }),
  };
  const [found, total] = await Promise.all([
    Notification.find({
      ...filter,
      // `sanitizeFilter` is on: operators the server writes itself are trusted.
      ...(cursor && { _id: trusted({ $lt: cursor }) }),
    })
      .sort({ _id: -1 })
      .skip(cursor ? 0 : (page - 1) * limit)
      .limit(limit + 1)
      .lean(),
    Notification.countDocuments(filter),
  ]);
  const items = found.slice(0, limit).map(toPublicNotification);
  return {
    items,
    nextCursor: found.length > limit ? items.at(-1)!.id : null,
    total,
  };
}

export function countUnread(userId: Types.ObjectId): Promise<number> {
  return Notification.countDocuments({ userId, readAt: null });
}

/** Reading twice keeps the first time. */
export async function markRead(
  userId: Types.ObjectId,
  id: string,
): Promise<void> {
  const { modifiedCount } = await Notification.updateOne(
    { _id: id, userId, readAt: null },
    { readAt: new Date() },
  );
  if (modifiedCount === 0 && !(await Notification.exists({ _id: id, userId })))
    throw new NotFoundError();
}

export async function markAllRead(userId: Types.ObjectId): Promise<void> {
  await Notification.updateMany(
    { userId, readAt: null },
    { readAt: new Date() },
  );
}

/** The in-app toggles, every category filled in (PRD §4.19). */
export async function getSettings(
  userId: Types.ObjectId,
): Promise<Record<NotificationCategory, boolean>> {
  const user = await User.findById(userId).select("notificationPrefs");
  if (!user) throw new NotFoundError();
  return user.toObject().notificationPrefs;
}

export async function updateSettings(
  userId: Types.ObjectId,
  changes: Partial<Record<NotificationCategory, boolean>>,
): Promise<Record<NotificationCategory, boolean>> {
  const user = await User.findById(userId).select("notificationPrefs");
  if (!user) throw new NotFoundError();
  for (const [category, on] of Object.entries(changes))
    user.set(`notificationPrefs.${category}`, on);
  await user.save();
  return user.toObject().notificationPrefs;
}
