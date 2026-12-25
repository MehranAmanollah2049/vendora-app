// Who may listen to which private channel (PRD §6, §8.1).
import type { Types } from "mongoose";

import { realtime } from "../../lib/drivers/realtime.js";
import { ForbiddenError } from "../../lib/errors.js";
import type { UserFields } from "../users/user.types.js";

export const userChannel = (userId: Types.ObjectId) =>
  `private-user-${userId.toHexString()}`;

/** Every open device of one account, each as its session: Profile shows
 * which are active right now. */
export const presenceChannel = (userId: Types.ObjectId) =>
  `presence-user-${userId.toHexString()}`;

export const storeChannel = (storeId: Types.ObjectId) =>
  `private-store-${storeId.toHexString()}`;

export function authorizeChannel(
  user: Pick<UserFields, "_id" | "storeId" | "role">,
  sessionId: Types.ObjectId,
  socketId: string,
  channel: string,
): { auth: string; channel_data?: string } {
  if (channel === presenceChannel(user._id)) {
    return realtime().authorize(socketId, channel, sessionId.toHexString());
  }
  const allowed =
    channel === userChannel(user._id) ||
    (user.storeId !== null && channel === storeChannel(user.storeId)) ||
    (user.role === "admin" && channel === "private-admins");
  if (!allowed) throw new ForbiddenError();
  return realtime().authorize(socketId, channel);
}
