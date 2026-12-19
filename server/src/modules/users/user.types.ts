import type { Types } from "mongoose";

import type { Locale } from "../../lib/locale.js";

export const ROLES = ["user", "admin"] as const;
export type Role = (typeof ROLES)[number];

export const USER_STATUSES = ["active", "deactivated"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

/** PRD §4.19. */
export const NOTIFICATION_CATEGORIES = [
  "orders",
  "payments",
  "requests",
  "qa",
  "reviews",
  "seller",
  "admin",
  "promotions",
] as const;

/** The `User` shape the API returns (PRD §7.3). */
export type PublicUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  storeId: string | null;
  avatarUrl: string | null;
  locale: Locale;
};

export type UserFields = {
  _id: Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string | null;
  emailVerifiedAt: Date | null;
  pendingEmail: string | null;
  googleId: string | null;
  telegramId: string | null;
  telegramUsername: string | null;
  role: Role;
  status: UserStatus;
  storeId: Types.ObjectId | null;
  avatarUrl: string | null;
  locale: Locale;
  notificationPrefs: Record<(typeof NOTIFICATION_CATEGORIES)[number], boolean>;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};
