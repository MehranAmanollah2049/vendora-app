// Profile → Security (PRD §12.6): the authenticator app and passkeys, and
// the passkey sign-in on `/login`.
import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { authOf } from "../../middleware/authenticate.js";
import { toPublicUser } from "../users/user.model.js";
import { setAuthCookies } from "./auth.cookies.js";
import { clientInfoOf } from "./auth.controller.js";
import type { RecoveryCodeBody, VerifyCodeBody } from "./auth.schemas.js";
import {
  addPasskey,
  authenticationOptions,
  listPasskeys,
  registrationOptions,
  removePasskey,
  renamePasskey,
  signInWithPasskey,
} from "./passkey.service.js";
import {
  disableTwoFactor,
  enableTwoFactor,
  regenerateRecoveryCodes,
  startTwoFactorSetup,
} from "./two-factor.service.js";
import {
  sendVerifyEmail,
  verifyWithCode,
  verifyWithPasskey,
  verifyWithRecoveryCode,
} from "./step-up.service.js";

export const twoFactorSetupController: RequestHandler = async (req, res) => {
  res.json({ data: await startTwoFactorSetup(authOf(req).user) });
};

export const twoFactorEnableController: RequestHandler = async (req, res) => {
  const recoveryCodes = await enableTwoFactor(
    authOf(req).user,
    (req.body as VerifyCodeBody).code,
  );
  res.json({ data: { recoveryCodes } });
};

export const twoFactorDisableController: RequestHandler = async (req, res) => {
  await disableTwoFactor(authOf(req).user);
  res.status(204).end();
};

export const recoveryCodesController: RequestHandler = async (req, res) => {
  const recoveryCodes = await regenerateRecoveryCodes(authOf(req).user);
  res.json({ data: { recoveryCodes } });
};

export const passkeysController: RequestHandler = async (req, res) => {
  res.json({ data: await listPasskeys(authOf(req).user._id) });
};

export const passkeyOptionsController: RequestHandler = async (req, res) => {
  res.json({ data: { options: await registrationOptions(authOf(req).user) } });
};

export const addPasskeyController: RequestHandler = async (req, res) => {
  const passkey = await addPasskey(
    authOf(req).user,
    (req.body as { response: Parameters<typeof addPasskey>[1] }).response,
    req.get("user-agent") ?? "",
  );
  res.status(201).json({ data: passkey });
};

export const renamePasskeyController: RequestHandler = async (req, res) => {
  const passkey = await renamePasskey(
    authOf(req).user._id,
    req.params.id as string,
    (req.body as { name: string }).name,
  );
  res.json({ data: passkey });
};

export const removePasskeyController: RequestHandler = async (req, res) => {
  await removePasskey(authOf(req).user._id, req.params.id as string);
  res.status(204).end();
};

export const passkeySignInOptionsController: RequestHandler = async (
  _req,
  res,
) => {
  res.json({ data: { options: await authenticationOptions(null) } });
};

/** A Session straight away: a passkey needs no second step. */
export const passkeySignInController: RequestHandler = async (req, res) => {
  const { user, tokens } = await signInWithPasskey(
    (req.body as { response: Parameters<typeof signInWithPasskey>[0] })
      .response,
    clientInfoOf(req),
    requestLocale(req),
  );
  setAuthCookies(res, tokens);
  res.json({ data: { user: toPublicUser(user) } });
};

// The check before a sensitive action: each answers `{ verifiedUntil }`.
export const verifyCodeStepController: RequestHandler = async (req, res) => {
  const { user, session } = authOf(req);
  res.json({
    data: await verifyWithCode(
      user,
      session,
      (req.body as VerifyCodeBody).code,
    ),
  });
};

export const verifyRecoveryStepController: RequestHandler = async (
  req,
  res,
) => {
  const { user, session } = authOf(req);
  res.json({
    data: await verifyWithRecoveryCode(
      user,
      session,
      (req.body as RecoveryCodeBody).recoveryCode,
    ),
  });
};

export const verifyEmailStepController: RequestHandler = async (req, res) => {
  const challenge = await sendVerifyEmail(authOf(req).user, requestLocale(req));
  res.status(202).json({ data: { challenge } });
};

export const verifyPasskeyOptionsController: RequestHandler = async (
  req,
  res,
) => {
  res.json({
    data: { options: await authenticationOptions(authOf(req).user) },
  });
};

export const verifyPasskeyStepController: RequestHandler = async (req, res) => {
  const { user, session } = authOf(req);
  res.json({
    data: await verifyWithPasskey(
      user,
      session,
      (req.body as { response: Parameters<typeof verifyWithPasskey>[2] })
        .response,
    ),
  });
};
