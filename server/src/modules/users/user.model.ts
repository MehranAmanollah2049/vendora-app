import { model, Schema, type HydratedDocument } from "mongoose";

import { LOCALES } from "../../lib/locale.js";
import {
  NOTIFICATION_CATEGORIES,
  ROLES,
  USER_STATUSES,
  type PublicUser,
  type UserFields,
} from "./user.types.js";

// PRD §3.1.
const userSchema = new Schema<UserFields>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: { type: String, required: true, trim: true, lowercase: true },
    passwordHash: { type: String, default: null },
    emailVerifiedAt: { type: Date, default: null },
    pendingEmail: { type: String, default: null },
    googleId: { type: String, default: null },
    telegramId: { type: String, default: null },
    telegramUsername: { type: String, default: null },
    role: { type: String, enum: ROLES, default: "user" },
    status: { type: String, enum: USER_STATUSES, default: "active" },
    storeId: { type: Schema.Types.ObjectId, default: null },
    avatarUrl: { type: String, default: null },
    locale: { type: String, enum: LOCALES, default: "en" },
    // All on by default (PRD §4.19).
    notificationPrefs: new Schema(
      Object.fromEntries(
        NOTIFICATION_CATEGORIES.map((c) => [
          c,
          { type: Boolean, default: true },
        ]),
      ),
      { _id: false },
    ),
    lastLoginAt: { type: Date, default: null },
    twoFactor: {
      type: new Schema(
        {
          secret: { type: String, required: true },
          enabledAt: { type: Date, default: null },
          lastStep: { type: Number, default: 0 },
          recoveryCodes: { type: [String], default: [] },
        },
        { _id: false },
      ),
      default: null,
    },
  },
  { timestamps: true },
);
userSchema.path("notificationPrefs").default(() => ({}));

userSchema.index({ email: 1 }, { unique: true });
// Partial: many accounts hold `null`, each id only one.
for (const field of ["googleId", "telegramId"] as const) {
  userSchema.index(
    { [field]: 1 },
    {
      unique: true,
      partialFilterExpression: { [field]: { $type: "string" } },
    },
  );
}

export const User = model<UserFields>("User", userSchema);
export type UserDocument = HydratedDocument<UserFields>;

/** The only way a user leaves the server: never holds secrets (PRD §7.3). */
export function toPublicUser(user: UserFields): PublicUser {
  return {
    id: user._id.toHexString(),
    name: user.name,
    email: user.email,
    role: user.role,
    storeId: user.storeId?.toHexString() ?? null,
    avatarUrl: user.avatarUrl ?? null,
    locale: user.locale,
    createdAt: user.createdAt.toISOString(),
  };
}
