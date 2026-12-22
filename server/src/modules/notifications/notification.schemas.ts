import { z } from "zod";

import { NOTIFICATION_CATEGORIES } from "../users/user.types.js";

const objectId = z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id");

export const listNotificationsQuery = z.strictObject({
  unread: z.literal("1").optional(),
  category: z.enum(NOTIFICATION_CATEGORIES).optional(),
  cursor: objectId.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListNotificationsQuery = z.infer<typeof listNotificationsQuery>;

export const notificationParams = z.strictObject({ id: objectId });
export type NotificationParams = z.infer<typeof notificationParams>;

/** Only the categories that change; at least one. */
export const notificationSettingsBody = z
  .strictObject(
    Object.fromEntries(
      NOTIFICATION_CATEGORIES.map((c) => [c, z.boolean().optional()]),
    ) as Record<
      (typeof NOTIFICATION_CATEGORIES)[number],
      z.ZodOptional<z.ZodBoolean>
    >,
  )
  .refine((b) => Object.keys(b).length > 0, "Name at least one category");
export type NotificationSettingsBody = z.infer<typeof notificationSettingsBody>;
