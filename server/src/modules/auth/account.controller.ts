import type { RequestHandler } from "express";

import { storage } from "../../lib/drivers/storage.js";
import { ForbiddenError } from "../../lib/errors.js";
import { requestLocale } from "../../lib/locale.js";
import { authOf } from "../../middleware/authenticate.js";
import {
  IMAGE_CONTENT_TYPE,
  toAvatarImage,
  toBannerImage,
  toStoryImage,
  toProductImage,
} from "../uploads/image.js";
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
import { storeOf } from "../seller/seller.guard.js";
import { requireStoryStore } from "../stories/story.guard.js";
import { recordStoryUpload } from "../stories/story-upload.js";
import { clearAuthCookies } from "./auth.cookies.js";
import type {
  ChangeEmailBody,
  ChangePasswordBody,
  ResetLinkBody,
  TelegramBody,
  UploadImageQuery,
} from "./auth.schemas.js";
import {
  confirmEmailChange,
  requestEmailChange,
} from "./email-change.service.js";

export const securityController: RequestHandler = async (req, res) => {
  const { user, session } = authOf(req);
  res.json({ data: await securityOf(user, session) });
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
  const { kind } = req.query as unknown as UploadImageQuery;
  // `imageUpload` guarantees the file. A logo is a square, as an avatar.
  const file = req.file!.buffer;
  const webp = await (kind === "product"
    ? toProductImage(file)
    : kind === "banner"
      ? toBannerImage(file)
      : kind === "story"
        ? toStoryImage(file)
        : toAvatarImage(file));
  const key = `${crypto.randomUUID()}.webp`;
  // A story may use only its own store's uploads (14B).
  if (kind === "story") await recordStoryUpload(key, storeOf(req));
  const { url } = await storage().put(key, webp, IMAGE_CONTENT_TYPE);
  res.status(201).json({ data: { url } });
};

/** Product photos and store logos are for sellers and admins (PRD §7.3);
 * checked before the file is read. */
export const uploadKindGuard: RequestHandler = (req, res, next) => {
  const { kind } = req.query as unknown as UploadImageQuery;
  // Story photos: a seller's store, or Vendora for an admin.
  if (kind === "story") return requireStoryStore(req, res, next);
  const { user } = authOf(req);
  if (kind !== "avatar" && !user.storeId && user.role !== "admin") {
    throw new ForbiddenError();
  }
  // Banners are the admins' (10N).
  if (kind === "banner" && user.role !== "admin") throw new ForbiddenError();
  next();
};
