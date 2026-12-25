// Two-factor sign-in with an authenticator app (PRD §5). The secret is
// sealed with TOTP_ENCRYPTION_KEY; recovery codes are kept only as HMACs.
// Every use is one conditional update, so a code can't be used twice, even
// by two parallel requests.
import { randomBytes } from "node:crypto";

import { trusted } from "mongoose";

import { authSettings } from "../../config/auth.js";
import { hashCode } from "../../lib/codes.js";
import { ConflictError, ValidationError } from "../../lib/errors.js";
import { openSecret, sealSecret } from "../../lib/secret-box.js";
import {
  base32Encode,
  generateTotpSecret,
  matchTotp,
  otpauthUri,
} from "../../lib/totp.js";
import { User, type UserDocument } from "../users/user.model.js";
import type { UserFields } from "../users/user.types.js";
import { tell } from "./account.service.js";
import { forgetChecks } from "./session.service.js";

export const RECOVERY_CODE_COUNT = 10;
const WRONG_CODE = "That code is wrong";

/** Whether sign-ins of this account end on the app-code step. */
export const hasTwoFactor = (user: Pick<UserFields, "twoFactor">) =>
  Boolean(user.twoFactor?.enabledAt);

/** Recovery codes are typed by hand: case, spaces and dashes don't count. */
const normalizeRecovery = (code: string) =>
  code.toLowerCase().replace(/[^a-z2-7]/g, "");
const hashRecovery = (code: string) =>
  hashCode(`recovery:${normalizeRecovery(code)}`, authSettings().codeSecret);

/** 10 codes like `k7d2m-q4xa9` (50 random bits each), and their hashes. */
function newRecoveryCodes() {
  const codes = Array.from({ length: RECOVERY_CODE_COUNT }, () => {
    const s = base32Encode(randomBytes(7)).slice(0, 10).toLowerCase();
    return `${s.slice(0, 5)}-${s.slice(5)}`;
  });
  return { codes, hashes: codes.map(hashRecovery) };
}

/** An app code for this account, spent so it never works again. */
export async function useAppCode(
  user: UserFields,
  code: string,
  now = new Date(),
): Promise<boolean> {
  const twoFactor = user.twoFactor;
  if (!twoFactor?.enabledAt) return false;
  const step = matchTotp(
    openSecret(twoFactor.secret, authSettings().totpKey),
    code,
    now,
  );
  if (step === null) return false;
  const spent = await User.updateOne(
    {
      _id: user._id,
      "twoFactor.secret": twoFactor.secret,
      "twoFactor.lastStep": trusted({ $lt: step }),
    },
    { $set: { "twoFactor.lastStep": step } },
  );
  return spent.modifiedCount === 1;
}

/** A recovery code, crossed off the list; the owner is told. */
export async function useRecoveryCode(
  user: UserFields,
  code: string,
): Promise<boolean> {
  const hash = hashRecovery(code);
  const after = await User.findOneAndUpdate(
    {
      _id: user._id,
      "twoFactor.enabledAt": trusted({ $ne: null }),
      "twoFactor.recoveryCodes": hash,
    },
    { $pull: { "twoFactor.recoveryCodes": hash } },
    { returnDocument: "after" },
  );
  if (!after) return false;
  tell(user._id, {
    category: "security",
    type: "two_factor.recovery_used",
    params: { left: after.twoFactor?.recoveryCodes.length ?? 0 },
  });
  return true;
}

/** `POST /me/two-factor/setup`: a new secret, not on until confirmed. A
 * second setup replaces the first. */
export async function startTwoFactorSetup(
  user: UserDocument,
): Promise<{ secret: string; uri: string }> {
  const secret = generateTotpSecret();
  // `twoFactor.enabledAt: null` also matches an account with no twoFactor.
  const started = await User.updateOne(
    { _id: user._id, "twoFactor.enabledAt": null },
    {
      $set: {
        twoFactor: {
          secret: sealSecret(secret, authSettings().totpKey),
          enabledAt: null,
          lastStep: 0,
          recoveryCodes: [],
        },
      },
    },
  );
  if (started.matchedCount === 0) throw alreadyOn();
  return { secret, uri: otpauthUri(secret, user.email) };
}

const alreadyOn = () =>
  new ConflictError("CONFLICT", "Two-factor sign-in is already on");
const notOn = () => new ConflictError("CONFLICT", "Two-factor sign-in is off");

/** `POST /me/two-factor { code }`: the first code from the app turns it on
 * and makes the recovery codes, shown this once. */
export async function enableTwoFactor(
  user: UserDocument,
  code: string,
  now = new Date(),
): Promise<string[]> {
  const twoFactor = user.twoFactor;
  if (twoFactor?.enabledAt) throw alreadyOn();
  if (!twoFactor) {
    throw new ConflictError("CONFLICT", "Start the setup again");
  }
  const step = matchTotp(
    openSecret(twoFactor.secret, authSettings().totpKey),
    code,
    now,
  );
  if (step === null) throw new ValidationError({ code: WRONG_CODE });

  const { codes, hashes } = newRecoveryCodes();
  const enabled = await User.updateOne(
    {
      _id: user._id,
      "twoFactor.secret": twoFactor.secret,
      "twoFactor.enabledAt": null,
    },
    {
      $set: {
        "twoFactor.enabledAt": now,
        "twoFactor.lastStep": step,
        "twoFactor.recoveryCodes": hashes,
      },
    },
  );
  if (enabled.modifiedCount === 0) {
    throw new ConflictError("CONFLICT", "Start the setup again");
  }
  await forgetChecks(user._id);
  tell(user._id, {
    category: "security",
    type: "two_factor.enabled",
    params: {},
  });
  return codes;
}

/** `POST /me/two-factor/disable` (behind the check, `requireVerified`):
 * back to the emailed Sign-in code. */
export async function disableTwoFactor(user: UserDocument): Promise<void> {
  if (!hasTwoFactor(user)) throw notOn();
  await User.updateOne({ _id: user._id }, { $set: { twoFactor: null } });
  await forgetChecks(user._id);
  tell(user._id, {
    category: "security",
    type: "two_factor.disabled",
    params: {},
  });
}

/** `POST /me/two-factor/recovery-codes` (behind the check): 10 new codes;
 * the old ones stop working. */
export async function regenerateRecoveryCodes(
  user: UserDocument,
): Promise<string[]> {
  if (!hasTwoFactor(user)) throw notOn();
  const { codes, hashes } = newRecoveryCodes();
  const saved = await User.updateOne(
    { _id: user._id, "twoFactor.enabledAt": trusted({ $ne: null }) },
    { $set: { "twoFactor.recoveryCodes": hashes } },
  );
  if (saved.matchedCount === 0) throw notOn();
  return codes;
}
