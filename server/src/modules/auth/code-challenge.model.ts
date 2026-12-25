import { model, Schema, type HydratedDocument, type Types } from "mongoose";

import { RUNTIME_COLLECTIONS } from "../../db/collections.js";
import type { SignInMethod } from "../notifications/notification.types.js";

/** `two_factor`: the code comes from the person's authenticator app, so
 * nothing is emailed or stored. `verify`: an emailed code for the check
 * before a sensitive action (an account with a passkey but no app). */
export const CODE_PURPOSES = [
  "sign_in",
  "sign_up",
  "two_factor",
  "verify",
] as const;
export type CodePurpose = (typeof CODE_PURPOSES)[number];

/** The limits of PRD §5. */
export const CODE_RULES = {
  codeTtlSeconds: 10 * 60,
  challengeTtlSeconds: 30 * 60,
  maxAttempts: 5,
  maxResends: 3,
  resendAfterSeconds: 60,
} as const;

export type CodeChallengeFields = {
  _id: Types.ObjectId;
  purpose: CodePurpose;
  challengeHash: string;
  /** Sign-in only: a sign-up has no User yet. */
  userId: Types.ObjectId | null;
  email: string;
  /** Sign-up only: the account to create once the code is right. */
  pending: { name: string; passwordHash: string } | null;
  /** `two_factor` only: how the first step signed in, for the Session. */
  method: SignInMethod | null;
  /** Null for a sign-up with a taken email (no code can ever be right) and
   * for `two_factor`. */
  codeHash: string | null;
  attempts: number;
  resendCount: number;
  lastSentAt: Date;
  codeExpiresAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

// PRD §3.2. The raw challenge id lives only in the `code_challenge` cookie
// and the code only in the email: the database keeps hashes of both.
const codeChallengeSchema = new Schema<CodeChallengeFields>(
  {
    purpose: { type: String, enum: CODE_PURPOSES, required: true },
    challengeHash: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, default: null },
    email: { type: String, required: true, lowercase: true, trim: true },
    pending: {
      type: new Schema(
        {
          name: { type: String, required: true },
          passwordHash: { type: String, required: true },
        },
        { _id: false },
      ),
      default: null,
    },
    method: { type: String, default: null },
    codeHash: { type: String, default: null },
    attempts: { type: Number, default: 0 },
    resendCount: { type: Number, default: 0 },
    lastSentAt: { type: Date, required: true },
    codeExpiresAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  {
    collection: RUNTIME_COLLECTIONS.codeChallenges,
    timestamps: true,
  },
);

codeChallengeSchema.index({ challengeHash: 1 }, { unique: true });
codeChallengeSchema.index({ email: 1 });
// MongoDB deletes a challenge 30 minutes after it started, used or not.
codeChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const CodeChallenge = model<CodeChallengeFields>(
  "CodeChallenge",
  codeChallengeSchema,
);
export type CodeChallengeDocument = HydratedDocument<CodeChallengeFields>;
