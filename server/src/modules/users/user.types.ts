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
  "security",
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

/** The `User` shape the API returns (PRD §7.3). */
export type PublicUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  storeId: string | null;
  avatarUrl: string | null;
  locale: Locale;
  createdAt: string;
};

/** The authenticator app (PRD §5). `enabledAt` null: set up but not yet
 * confirmed with a code. */
export type TwoFactorFields = {
  /** The base32 secret, sealed with TOTP_ENCRYPTION_KEY. */
  secret: string;
  enabledAt: Date | null;
  /** The newest 30 s step a code was accepted for: no code works twice. */
  lastStep: number;
  /** HMACs (CODE_HMAC_SECRET) of the unused recovery codes. */
  recoveryCodes: string[];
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
  notificationPrefs: Record<NotificationCategory, boolean>;
  lastLoginAt: Date | null;
  twoFactor: TwoFactorFields | null;
  createdAt: Date;
  updatedAt: Date;
};
