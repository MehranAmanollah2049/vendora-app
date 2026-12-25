import { model, Schema, type HydratedDocument, type Types } from "mongoose";

import { RUNTIME_COLLECTIONS } from "../../db/collections.js";

/** A passkey (WebAuthn credential) that signs one user in (PRD §3.2, §5). */
export type PasskeyFields = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  /** The credential id, base64url, as the browser sends it. */
  credentialId: string;
  publicKey: Buffer;
  /** The authenticator's signature counter (most passkeys keep it at 0). */
  counter: number;
  transports: string[];
  /** Shown in Profile; the device label it was made on until renamed. */
  name: string;
  lastUsedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

const passkeySchema = new Schema<PasskeyFields>(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    credentialId: { type: String, required: true },
    publicKey: { type: Buffer, required: true },
    counter: { type: Number, default: 0 },
    transports: { type: [String], default: [] },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    lastUsedAt: { type: Date, default: null },
  },
  { collection: RUNTIME_COLLECTIONS.passkeys, timestamps: true },
);
passkeySchema.index({ credentialId: 1 }, { unique: true });
passkeySchema.index({ userId: 1, createdAt: 1 });

export const Passkey = model<PasskeyFields>("Passkey", passkeySchema);
export type PasskeyDocument = HydratedDocument<PasskeyFields>;

/** A WebAuthn challenge we handed out, single use, 5 minutes. `userId` is
 * set when adding a passkey, null for a passkey sign-in. */
export type WebAuthnChallengeFields = {
  _id: Types.ObjectId;
  challenge: string;
  userId: Types.ObjectId | null;
  expiresAt: Date;
};

const webAuthnChallengeSchema = new Schema<WebAuthnChallengeFields>(
  {
    challenge: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, default: null },
    expiresAt: { type: Date, required: true },
  },
  { collection: RUNTIME_COLLECTIONS.webauthnChallenges, versionKey: false },
);
webAuthnChallengeSchema.index({ challenge: 1 }, { unique: true });
webAuthnChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const WebAuthnChallenge = model<WebAuthnChallengeFields>(
  "WebAuthnChallenge",
  webAuthnChallengeSchema,
);
