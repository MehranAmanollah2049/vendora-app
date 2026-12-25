import { UnauthorizedError } from "../../lib/errors.js";
import type { Locale } from "../../lib/locale.js";
import {
  hashPassword,
  needsRehash,
  verifyDummyPassword,
  verifyPassword,
} from "../../lib/password.js";
import { User, type UserDocument } from "../users/user.model.js";
import type { LoginBody, SignupBody } from "./auth.schemas.js";
import {
  startSignInChallenge,
  startSignUpChallenge,
  startTwoFactorChallenge,
  type PublicChallenge,
} from "./code-challenge.service.js";
import { hasTwoFactor } from "./two-factor.service.js";

/**
 * Email + password sign-in, step one (PRD §5). Unknown email, wrong
 * password, Google-only and deactivated accounts all get the same error
 * after the same amount of argon2 work, so nobody learns which emails
 * exist. A correct password creates no Session: it starts a Sign-in code
 * challenge, finished by `verifyCode`.
 */
export async function signIn(
  input: LoginBody,
  locale: Locale,
): Promise<{ challengeId: string; challenge: PublicChallenge }> {
  const user = await checkCredentials(input);
  if (!user) {
    throw new UnauthorizedError(
      "INVALID_CREDENTIALS",
      "Invalid email or password",
    );
  }

  // Keep hashes on today's parameters. Only this step knows the password,
  // so it happens before the code.
  if (user.passwordHash && needsRehash(user.passwordHash)) {
    user.passwordHash = await hashPassword(input.password);
    await user.save();
  }

  // With two-factor sign-in on, the app's code replaces the emailed one.
  return hasTwoFactor(user)
    ? startTwoFactorChallenge(user, "password")
    : startSignInChallenge(user, locale);
}

/**
 * Sign-up, step one (PRD §5). No User exists until the code is confirmed,
 * and the answer never tells whether the email has an account: both cases
 * do the same work (one argon2 hash, one email).
 */
export async function signUp(
  input: SignupBody,
  locale: Locale,
): Promise<{ challengeId: string; challenge: PublicChallenge }> {
  const passwordHash = await hashPassword(input.password);
  const taken = (await User.exists({ email: input.email })) !== null;
  return startSignUpChallenge(
    { name: input.name, email: input.email, passwordHash },
    taken,
    locale,
  );
}

/** The user, if the password is right and the account may sign in. */
async function checkCredentials(
  input: LoginBody,
): Promise<UserDocument | undefined> {
  const user = await User.findOne({ email: input.email });
  if (!user?.passwordHash) {
    await verifyDummyPassword(input.password);
    return undefined;
  }
  if (!(await verifyPassword(user.passwordHash, input.password))) {
    return undefined;
  }
  return user.status === "active" ? user : undefined;
}
