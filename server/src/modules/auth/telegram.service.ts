// Sign in with Telegram (PRD §5, ADR 0002). Only an account that connected
// Telegram in its profile can use it: Telegram shares no email, so it never
// creates or matches an account. No Sign-in code: Telegram has already
// confirmed the person in their app.
import { createRemoteJWKSet, jwtVerify } from "jose";

import { getEnv } from "../../config/env.js";
import { UnauthorizedError } from "../../lib/errors.js";
import type { Locale } from "../../lib/locale.js";
import { logger } from "../../lib/logger.js";
import { User, type UserDocument } from "../users/user.model.js";
import { finishSignIn, type SignInStep } from "./code-challenge.service.js";
import type { ClientInfo } from "./session.service.js";

export const TELEGRAM = {
  issuer: "https://oauth.telegram.org",
  jwksUrl: "https://oauth.telegram.org/.well-known/jwks.json",
} as const;

/** Every refusal looks the same to the caller; the reason goes to the logs. */
function authFailed(reason: string): UnauthorizedError {
  logger.warn({ reason }, "telegram sign-in failed");
  return new UnauthorizedError(
    "TELEGRAM_AUTH_FAILED",
    "Couldn't confirm your Telegram account",
  );
}

export type TelegramIdentity = {
  /** Telegram's user id (the `id` claim; `sub` is another number). */
  telegramId: string;
  username: string | null;
};

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;

/**
 * Proves the ID token came from Telegram, for our bot, in the last five
 * minutes: signature (Telegram's published keys), `iss`, `aud`, `exp`, `iat`.
 */
export async function verifyTelegramToken(
  idToken: string,
): Promise<TelegramIdentity> {
  jwks ??= createRemoteJWKSet(new URL(TELEGRAM.jwksUrl));
  let payload: Record<string, unknown>;
  try {
    ({ payload } = await jwtVerify(idToken, jwks, {
      issuer: TELEGRAM.issuer,
      // The bot's id, its login Client ID, is the token's first part.
      audience: getEnv().TELEGRAM_BOT_TOKEN.split(":")[0]!,
      algorithms: ["RS256"],
      maxTokenAge: "5m",
      clockTolerance: 30,
    }));
  } catch (error) {
    throw authFailed(`id_token rejected (${(error as Error).name})`);
  }
  // Real tokens may carry `id` as a string; both forms mean the same user.
  const id = payload.id;
  const telegramId =
    Number.isSafeInteger(id) ||
    (typeof id === "string" && /^\d{1,19}$/.test(id))
      ? String(id)
      : null;
  if (!telegramId) {
    // Claim names and types only (no values), to see what Telegram sent.
    const claims = Object.entries(payload).map(([k, v]) => `${k}:${typeof v}`);
    throw authFailed(`no id claim (${claims.join(", ")})`);
  }
  const username = payload.preferred_username;
  return {
    telegramId,
    username: typeof username === "string" ? username : null,
  };
}

/** `POST /auth/telegram`: signs in the user who connected this Telegram. */
export async function signInWithTelegram(
  idToken: string,
  client: ClientInfo,
  locale: Locale,
  now = new Date(),
): Promise<{ user: UserDocument; step: SignInStep }> {
  const { telegramId, username } = await verifyTelegramToken(idToken);
  const user = await User.findOne({ telegramId });
  if (!user) {
    throw new UnauthorizedError(
      "TELEGRAM_NOT_LINKED",
      "No account is connected to this Telegram account",
    );
  }
  if (user.status !== "active") throw authFailed("account can't sign in");

  user.telegramUsername = username;
  user.lastLoginAt = now;
  user.locale = locale;
  await user.save();
  return { user, step: await finishSignIn(user, "telegram", client, now) };
}
