import { trusted, type Types } from "mongoose";

import { realtime } from "../../lib/drivers/realtime.js";
import { NotFoundError } from "../../lib/errors.js";
import { userChannel } from "../realtime/realtime.service.js";
import { User } from "../users/user.model.js";
import { Notification } from "./notification.model.js";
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

/** Newest first. The cursor is the last id of the page before: ids start with
 * their creation time. */
export async function listNotifications(
  userId: Types.ObjectId,
  {
    unread,
    cursor,
    limit,
  }: { unread: boolean; cursor?: string; limit: number },
): Promise<{ items: PublicNotification[]; nextCursor: string | null }> {
  const found = await Notification.find({
    userId,
    ...(unread && { readAt: null }),
    // `sanitizeFilter` is on: operators the server writes itself are trusted.
    ...(cursor && { _id: trusted({ $lt: cursor }) }),
  })
    .sort({ _id: -1 })
    .limit(limit + 1)
    .lean();
  const items = found.slice(0, limit).map(toPublicNotification);
  return {
    items,
    nextCursor: found.length > limit ? items.at(-1)!.id : null,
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
