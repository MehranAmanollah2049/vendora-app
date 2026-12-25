// Passkeys (PRD §5): added in Profile, then they sign in alone, with no
// password and no second step (the device and its lock are already two
// factors). Every challenge we hand out is stored and spent on first use.
// A passkey only works on the domain it was made on (ADR 0003).
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { isValidObjectId, trusted, Types } from "mongoose";

import { authSettings } from "../../config/auth.js";
import { deviceLabel } from "../../lib/device-label.js";
import {
  AppError,
  ConflictError,
  isDuplicateKeyError,
  NotFoundError,
  UnauthorizedError,
} from "../../lib/errors.js";
import type { Locale } from "../../lib/locale.js";
import { logger } from "../../lib/logger.js";
import { User, type UserDocument } from "../users/user.model.js";
import { tell } from "./account.service.js";
import type { IssuedTokens } from "./auth.cookies.js";
import {
  Passkey,
  WebAuthnChallenge,
  type PasskeyDocument,
  type PasskeyFields,
} from "./passkey.model.js";
import {
  createSession,
  forgetChecks,
  type ClientInfo,
} from "./session.service.js";

const CHALLENGE_TTL_MS = 5 * 60 * 1000;
/** Per account; plenty for every device a person owns. */
export const MAX_PASSKEYS = 10;

/** The `Passkey` shape of PRD §7.3. */
export type PublicPasskey = {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
};

const toPublic = (p: PasskeyFields): PublicPasskey => ({
  id: p._id.toHexString(),
  name: p.name,
  createdAt: p.createdAt.toISOString(),
  lastUsedAt: p.lastUsedAt?.toISOString() ?? null,
});

/** 400: the browser's passkey answer didn't check out (wrong challenge,
 * origin or signature, or the passkey was cancelled). */
const addFailed = () =>
  new AppError(400, "PASSKEY_FAILED", "The passkey couldn't be added");
/** 401: unknown passkey, bad signature, or an account that can't sign in. */
const signInFailed = () =>
  new UnauthorizedError("PASSKEY_FAILED", "That passkey didn't work");

async function issueChallenge(
  challenge: string,
  userId: Types.ObjectId | null,
  now: Date,
): Promise<void> {
  await WebAuthnChallenge.create({
    challenge,
    userId,
    expiresAt: new Date(now.getTime() + CHALLENGE_TTL_MS),
  });
}

/** The check the library runs on the challenge the browser signed: it must
 * be one we handed out to this person (or to a sign-in), and it's gone after. */
const spendChallenge =
  (userId: Types.ObjectId | null, now: Date) => async (challenge: string) =>
    (await WebAuthnChallenge.findOneAndDelete({
      challenge,
      userId,
      expiresAt: trusted({ $gt: now }),
    })) !== null;

const relyingParty = () => authSettings().webauthn;

/** `GET /me/passkeys`, oldest first. */
export async function listPasskeys(
  userId: Types.ObjectId,
): Promise<PublicPasskey[]> {
  const passkeys = await Passkey.find({ userId }).sort({ createdAt: 1 });
  return passkeys.map(toPublic);
}

/** `POST /me/passkeys/options`: what `navigator.credentials.create` needs.
 * The passkeys already added are excluded, so a device isn't added twice. */
export async function registrationOptions(
  user: UserDocument,
  now = new Date(),
): Promise<PublicKeyCredentialCreationOptionsJSON> {
  const existing = await Passkey.find({ userId: user._id });
  if (existing.length >= MAX_PASSKEYS) {
    throw new ConflictError(
      "CONFLICT",
      `You can add up to ${MAX_PASSKEYS} passkeys`,
    );
  }
  const options = await generateRegistrationOptions({
    rpName: "Vendora",
    rpID: relyingParty().rpId,
    userName: user.email,
    userDisplayName: user.name,
    userID: new Uint8Array(Buffer.from(user._id.toHexString(), "hex")),
    attestationType: "none",
    excludeCredentials: existing.map((p) => ({
      id: p.credentialId,
      transports: p.transports,
    })),
    // Discoverable, so it signs in without typing an email first.
    authenticatorSelection: {
      residentKey: "required",
      userVerification: "required",
    },
  });
  await issueChallenge(options.challenge, user._id, now);
  return options;
}

/** `POST /me/passkeys`: stores the passkey the browser just made, named
 * after this device. */
export async function addPasskey(
  user: UserDocument,
  response: RegistrationResponseJSON,
  userAgent: string,
  now = new Date(),
): Promise<PublicPasskey> {
  const { rpId, origin } = relyingParty();
  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: spendChallenge(user._id, now),
      expectedOrigin: origin,
      expectedRPID: rpId,
      requireUserVerification: true,
    });
  } catch (err) {
    logger.warn({ reason: (err as Error).message }, "passkey add failed");
    throw addFailed();
  }
  if (!verification.verified) throw addFailed();

  const { credential } = verification.registrationInfo;
  try {
    const passkey = await Passkey.create({
      userId: user._id,
      credentialId: credential.id,
      publicKey: Buffer.from(credential.publicKey),
      counter: credential.counter,
      transports: credential.transports ?? [],
      name: deviceLabel(userAgent),
    });
    await forgetChecks(user._id);
    tell(user._id, {
      category: "security",
      type: "passkey.added",
      params: { name: passkey.name },
    });
    return toPublic(passkey);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new ConflictError("CONFLICT", "This passkey is already added");
    }
    throw error;
  }
}

const passkeyFilter = (userId: Types.ObjectId, id: string) => {
  if (!isValidObjectId(id)) throw new NotFoundError("Passkey not found");
  return { _id: new Types.ObjectId(id), userId };
};

/** `PATCH /me/passkeys/:id { name }`. */
export async function renamePasskey(
  userId: Types.ObjectId,
  id: string,
  name: string,
): Promise<PublicPasskey> {
  const passkey = await Passkey.findOneAndUpdate(
    passkeyFilter(userId, id),
    { $set: { name } },
    { returnDocument: "after" },
  );
  if (!passkey) throw new NotFoundError("Passkey not found");
  return toPublic(passkey);
}

/** `DELETE /me/passkeys/:id`: it stops signing in at once. */
export async function removePasskey(
  userId: Types.ObjectId,
  id: string,
): Promise<void> {
  const passkey = await Passkey.findOneAndDelete(passkeyFilter(userId, id));
  if (!passkey) throw new NotFoundError("Passkey not found");
  await forgetChecks(userId);
  tell(userId, {
    category: "security",
    type: "passkey.removed",
    params: { name: passkey.name },
  });
}

/** Options for `navigator.credentials.get`. For a sign-in (`user` null) no
 * account is named: the browser offers the passkeys it holds for this site,
 * on the button or as autofill on the email field. For a check before a
 * sensitive action, only this person's passkeys. */
export async function authenticationOptions(
  user: UserDocument | null,
  now = new Date(),
): Promise<PublicKeyCredentialRequestOptionsJSON> {
  const mine = user ? await Passkey.find({ userId: user._id }) : [];
  const options = await generateAuthenticationOptions({
    rpID: relyingParty().rpId,
    userVerification: "required",
    allowCredentials: mine.map((p) => ({
      id: p.credentialId,
      transports: p.transports,
    })),
  });
  await issueChallenge(options.challenge, user?._id ?? null, now);
  return options;
}

/** Checks the browser's passkey answer against a challenge we handed out to
 * `userId` (null: a sign-in) and saves the passkey's use. Null when it
 * doesn't check out. */
export async function usePasskey(
  response: AuthenticationResponseJSON,
  userId: Types.ObjectId | null,
  now = new Date(),
): Promise<PasskeyDocument | null> {
  const passkey = await Passkey.findOne({
    credentialId: response.id,
    ...(userId ? { userId } : {}),
  });
  if (!passkey) return null;
  const { rpId, origin } = relyingParty();
  try {
    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: spendChallenge(userId, now),
      expectedOrigin: origin,
      expectedRPID: rpId,
      credential: {
        id: passkey.credentialId,
        publicKey: new Uint8Array(passkey.publicKey),
        counter: passkey.counter,
        transports: passkey.transports,
      },
      requireUserVerification: true,
    });
    if (!verification.verified) return null;
    passkey.counter = verification.authenticationInfo.newCounter;
  } catch (err) {
    logger.warn({ reason: (err as Error).message }, "passkey check failed");
    return null;
  }
  passkey.lastUsedAt = now;
  await passkey.save();
  return passkey;
}

/** `POST /auth/passkey`: the passkey alone signs in, a Session per device as
 * with every other sign-in. */
export async function signInWithPasskey(
  response: AuthenticationResponseJSON,
  client: ClientInfo,
  locale: Locale,
  now = new Date(),
): Promise<{ user: UserDocument; tokens: IssuedTokens }> {
  const passkey = await usePasskey(response, null, now);
  if (!passkey) throw signInFailed();
  const user = await User.findById(passkey.userId);
  if (user?.status !== "active") throw signInFailed();

  user.lastLoginAt = now;
  user.locale = locale;
  await user.save();
  return {
    user,
    tokens: await createSession(user, "passkey", client, now, {
      verified: true,
    }),
  };
}
