import { z } from "zod";

const objectId = z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id");

export const listNotificationsQuery = z.strictObject({
  unread: z.literal("1").optional(),
  cursor: objectId.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListNotificationsQuery = z.infer<typeof listNotificationsQuery>;

export const notificationParams = z.strictObject({ id: objectId });
export type NotificationParams = z.infer<typeof notificationParams>;
