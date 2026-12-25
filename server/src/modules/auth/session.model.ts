import { model, Schema, type HydratedDocument, type Types } from "mongoose";

import { RUNTIME_COLLECTIONS } from "../../db/collections.js";

export const REVOKED_REASONS = [
  "logout",
  "reuse_detected",
  "password_changed",
  "deactivated",
] as const;
export type RevokedReason = (typeof REVOKED_REASONS)[number];

export type SessionFields = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  refreshTokenHash: string;
  previousTokenHash: string | null;
  rotatedAt: Date | null;
  userAgent: string;
  ip: string;
  deviceLabel: string;
  lastUsedAt: Date;
  /** When this device last passed a 2FA or passkey check (sign-in counts);
   * sensitive actions need one in the last 10 minutes (PRD §5). */
  verifiedAt: Date | null;
  expiresAt: Date;
  absoluteExpiresAt: Date;
  revokedAt: Date | null;
  revokedReason: RevokedReason | null;
  createdAt: Date;
  updatedAt: Date;
};

// PRD §3.2: one per signed-in device.
const sessionSchema = new Schema<SessionFields>(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    refreshTokenHash: { type: String, required: true },
    previousTokenHash: { type: String, default: null },
    rotatedAt: { type: Date, default: null },
    userAgent: { type: String, default: "", maxlength: 256 },
    ip: { type: String, default: "" },
    deviceLabel: { type: String, default: "" },
    lastUsedAt: { type: Date, required: true },
    verifiedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
    absoluteExpiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    revokedReason: { type: String, enum: REVOKED_REASONS, default: null },
  },
  { collection: RUNTIME_COLLECTIONS.sessions, timestamps: true },
);

sessionSchema.index({ userId: 1 });
// MongoDB deletes a session once its sliding expiry has passed.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Session = model<SessionFields>("Session", sessionSchema);
export type SessionDocument = HydratedDocument<SessionFields>;

/** True while the session can still authenticate requests. */
export function isSessionLive(
  session: SessionFields,
  now = new Date(),
): boolean {
  return (
    session.revokedAt === null &&
    session.expiresAt > now &&
    session.absoluteExpiresAt > now
  );
}
