import type { RequestHandler } from "express";

import { storage } from "../../lib/drivers/storage.js";
import { requestLocale } from "../../lib/locale.js";
import { authOf } from "../../middleware/authenticate.js";
import { IMAGE_CONTENT_TYPE, toAvatarImage } from "../uploads/image.js";
import {
  changePassword,
  connectTelegram,
  disconnect,
  endOtherSessions,
  endSession,
  listSessions,
  securityOf,
  type Provider,
} from "./account.service.js";
import { clearAuthCookies } from "./auth.cookies.js";
import type {
  ChangeEmailBody,
  ChangePasswordBody,
  ResetLinkBody,
  TelegramBody,
} from "./auth.schemas.js";
import {
  confirmEmailChange,
  requestEmailChange,
} from "./email-change.service.js";

export const securityController: RequestHandler = async (req, res) => {
  res.json({ data: await securityOf(authOf(req).user) });
};

/** This device stays signed in; every other one is signed out. */
export const changePasswordController: RequestHandler = async (req, res) => {
  const { user, session } = authOf(req);
  await changePassword(user, session, req.body as ChangePasswordBody);
  res.status(204).end();
};

export const changeEmailController: RequestHandler = async (req, res) => {
  const emailChange = await requestEmailChange(
    authOf(req).user,
    (req.body as ChangeEmailBody).newEmail,
    requestLocale(req),
  );
  res.status(202).json({ data: { emailChange } });
};

export const confirmEmailController: RequestHandler = async (req, res) => {
  res.json({
    data: await confirmEmailChange(
      (req.body as ResetLinkBody).token,
      requestLocale(req),
    ),
  });
};

export const sessionsController: RequestHandler = async (req, res) => {
  const { user, session } = authOf(req);
  res.json({ data: await listSessions(user._id, session) });
};

export const endSessionController: RequestHandler<{ id: string }> = async (
  req,
  res,
) => {
  const { user, session } = authOf(req);
  const ended = await endSession(user._id, session, req.params.id);
  // Ending this device is signing out: its cookies go too.
  if (ended.current) clearAuthCookies(res);
  res.status(204).end();
};

export const logoutAllController: RequestHandler = async (req, res) => {
  const { user, session } = authOf(req);
  await endOtherSessions(user._id, session);
  res.status(204).end();
};

export const connectTelegramController: RequestHandler = async (req, res) => {
  const { user } = authOf(req);
  await connectTelegram(user, (req.body as TelegramBody).idToken);
  res.status(204).end();
};

export const disconnectController =
  (provider: Provider): RequestHandler =>
  async (req, res) => {
    await disconnect(authOf(req).user._id, provider);
    res.status(204).end();
  };

/** Stores a re-encoded image under a random name and answers its URL. */
export const uploadImageController: RequestHandler = async (req, res) => {
  // `imageUpload` guarantees the file.
  const webp = await toAvatarImage(req.file!.buffer);
  const { url } = await storage().put(
    `${crypto.randomUUID()}.webp`,
    webp,
    IMAGE_CONTENT_TYPE,
  );
  res.status(201).json({ data: { url } });
};
