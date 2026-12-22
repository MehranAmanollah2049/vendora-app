import { model, Schema, type HydratedDocument, type Types } from "mongoose";

import { RUNTIME_COLLECTIONS } from "../../db/collections.js";

export const ONE_TIME_TOKEN_TYPES = ["password_reset", "verify_email"] as const;
export type OneTimeTokenType = (typeof ONE_TIME_TOKEN_TYPES)[number];

/** How long each kind of link works (PRD §5). */
export const ONE_TIME_TOKEN_TTL_SECONDS: Record<OneTimeTokenType, number> = {
  password_reset: 30 * 60,
  verify_email: 30 * 60,
};

export type OneTimeTokenFields = {
  _id: Types.ObjectId;
  type: OneTimeTokenType;
  userId: Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

// PRD §3.2. Only the SHA-256 of the token is stored: the raw token exists
// only in the email, so a database leak reveals no working link.
const oneTimeTokenSchema = new Schema<OneTimeTokenFields>(
  {
    type: { type: String, enum: ONE_TIME_TOKEN_TYPES, required: true },
    userId: { type: Schema.Types.ObjectId, required: true },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { collection: RUNTIME_COLLECTIONS.oneTimeTokens, timestamps: true },
);

oneTimeTokenSchema.index({ tokenHash: 1 }, { unique: true });
oneTimeTokenSchema.index({ userId: 1, type: 1 });
// MongoDB deletes a token once it has expired, used or not.
oneTimeTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const OneTimeToken = model<OneTimeTokenFields>(
  "OneTimeToken",
  oneTimeTokenSchema,
);
export type OneTimeTokenDocument = HydratedDocument<OneTimeTokenFields>;
