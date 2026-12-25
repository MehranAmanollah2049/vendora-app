import type { Request, RequestHandler } from "express";

import { NotFoundError, UnauthorizedError } from "../../lib/errors.js";
import { requestLocale } from "../../lib/locale.js";
import { authOf } from "../../middleware/authenticate.js";
import { toPublicUser } from "../users/user.model.js";
import { updateUser } from "../users/user.service.js";
import {
  clearAuthCookies,
  clearChallengeCookie,
  readChallengeCookie,
  readRefreshCookie,
  setAuthCookies,
  setChallengeCookie,
  setCsrfCookie,
  setSessionCookies,
} from "./auth.cookies.js";
import type {
  ForgotPasswordBody,
  LoginBody,
  ResetLinkBody,
  ResetPasswordBody,
  SignupBody,
  TelegramBody,
  UpdateMeBody,
  RecoveryCodeBody,
  VerifyCodeBody,
} from "./auth.schemas.js";
import { signIn, signUp } from "./auth.service.js";
import { CODE_RULES } from "./code-challenge.model.js";
import {
  CodeExpiredError,
  getChallenge,
  type CodeKind,
  resendCode,
  verifyCode,
} from "./code-challenge.service.js";
import {
  requestPasswordReset,
  resetPassword,
  userForResetLink,
} from "./password-reset.service.js";
import {
  issueCsrfToken,
  refreshSession,
  revokeSession,
  type ClientInfo,
} from "./session.service.js";
import { signInWithTelegram } from "./telegram.service.js";

export function clientInfoOf(req: Request): ClientInfo {
  return { userAgent: req.get("user-agent") ?? "", ip: req.ip ?? "" };
}

/** Step one: a correct password answers 202 with the challenge and its
 * cookie, never a Session. */
export const loginController: RequestHandler = async (req, res) => {
  const { challengeId, challenge } = await signIn(
    req.body as LoginBody,
    requestLocale(req),
  );
  setChallengeCookie(res, challengeId, CODE_RULES.challengeTtlSeconds);
  res.status(202).json({ data: { challenge } });
};

/** Sign-up: the same 202 whether or not the email is free. */
export const signupController: RequestHandler = async (req, res) => {
  const { challengeId, challenge } = await signUp(
    req.body as SignupBody,
    requestLocale(req),
  );
  setChallengeCookie(res, challengeId, CODE_RULES.challengeTtlSeconds);
  res.status(202).json({ data: { challenge } });
};

/** `GET /auth/code`: the code page reloads its state from here. */
export const getCodeController: RequestHandler = async (req, res) => {
  const challenge = await getChallenge(readChallengeCookie(req));
  if (!challenge) {
    clearChallengeCookie(res);
    throw new NotFoundError("No sign-in code is waiting");
  }
  res.json({ data: { challenge } });
};

/** Step two: the right code creates the Session. The challenge cookie goes
 * once the challenge ends, either way. `recovery`: a recovery code instead
 * of the app's. */
export const verifyCodeController =
  (kind: CodeKind): RequestHandler =>
  async (req, res) => {
    try {
      const body = req.body as VerifyCodeBody | RecoveryCodeBody;
      const { user, tokens } = await verifyCode(
        readChallengeCookie(req),
        "code" in body ? body.code : body.recoveryCode,
        kind,
        clientInfoOf(req),
        requestLocale(req),
      );
      clearChallengeCookie(res);
      setAuthCookies(res, tokens);
      res.json({ data: { user: toPublicUser(user) } });
    } catch (error) {
      if (
        error instanceof CodeExpiredError ||
        error instanceof UnauthorizedError
      )
        clearChallengeCookie(res);
      throw error;
    }
  };

/** `POST /auth/telegram`: a Session straight away, no Sign-in code; with
 * two-factor sign-in on, a 202 with the app-code challenge instead. */
export const telegramController: RequestHandler = async (req, res) => {
  const { user, step } = await signInWithTelegram(
    (req.body as TelegramBody).idToken,
    clientInfoOf(req),
    requestLocale(req),
  );
  if ("tokens" in step) {
    setAuthCookies(res, step.tokens);
    res.json({ data: { user: toPublicUser(user) } });
    return;
  }
  setChallengeCookie(res, step.challengeId, CODE_RULES.challengeTtlSeconds);
  res.status(202).json({ data: { challenge: step.challenge } });
};

export const resendCodeController: RequestHandler = async (req, res) => {
  try {
    const challenge = await resendCode(
      readChallengeCookie(req),
      requestLocale(req),
    );
    res.status(202).json({ data: { challenge } });
  } catch (error) {
    if (error instanceof CodeExpiredError) clearChallengeCookie(res);
    throw error;
  }
};

/** Always 202, whether or not the email has an account. */
export const forgotPasswordController: RequestHandler = (req, res) => {
  requestPasswordReset(
    (req.body as ForgotPasswordBody).email,
    requestLocale(req),
  );
  res.status(202).end();
};

/** Whose password a reset link sets; a dead link is a 404. */
export const checkResetLinkController: RequestHandler = async (req, res) => {
  const { email } = await userForResetLink((req.body as ResetLinkBody).token);
  res.json({ data: { email } });
};

/** Sets the new password. This browser is signed out with the rest. */
export const resetPasswordController: RequestHandler = async (req, res) => {
  await resetPassword(req.body as ResetPasswordBody);
  clearAuthCookies(res);
  res.status(204).end();
};

/** Issues a fresh CSRF token for the current session. */
export const csrfController: RequestHandler = (req, res) => {
  const { session } = authOf(req);
  setCsrfCookie(res, issueCsrfToken(session.id), session.expiresAt);
  res.status(204).end();
};

/** Rotates the refresh token. Any failure clears the cookies, so the
 * browser stops trying with a dead session. */
export const refreshController: RequestHandler = async (req, res) => {
  try {
    const result = await refreshSession(readRefreshCookie(req));
    if (result.kind === "rotated") setAuthCookies(res, result.tokens);
    else setSessionCookies(res, result.tokens);
  } catch (error) {
    if (error instanceof UnauthorizedError) clearAuthCookies(res);
    throw error;
  }
  res.status(204).end();
};

export const logoutController: RequestHandler = async (req, res) => {
  await revokeSession(authOf(req).session._id, "logout");
  clearAuthCookies(res);
  res.status(204).end();
};

/** `GET /me`. */
export const meController: RequestHandler = (req, res) => {
  res.json({ data: { user: toPublicUser(authOf(req).user) } });
};

/** `PATCH /me`: answers with the saved user. */
export const updateMeController: RequestHandler = async (req, res) => {
  const user = await updateUser(authOf(req).user, req.body as UpdateMeBody);
  res.json({ data: { user: toPublicUser(user) } });
};
