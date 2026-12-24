import type { RequestHandler } from "express";
import type { Types } from "mongoose";

import { AppError, ForbiddenError } from "../../lib/errors.js";
import { authOf } from "../../middleware/authenticate.js";
import { Store } from "../stores/store.model.js";

/** Every `/seller` route (PRD §2): the caller must own a store. Goes after
 * `authenticate`; services then scope by `storeOf(req)`. A suspended
 * store's panel only reads (PRD §2.3): `403 STORE_SUSPENDED`. */
export const requireStore: RequestHandler = async (req, _res, next) => {
  const { storeId } = authOf(req).user;
  if (!storeId) {
    throw new ForbiddenError("You need a store to use the seller panel");
  }
  if (
    req.method !== "GET" &&
    (await Store.exists({ _id: storeId, status: "suspended" }))
  ) {
    throw new AppError(
      403,
      "STORE_SUSPENDED",
      "Your store is suspended, so its panel is read-only",
    );
  }
  next();
};

/** Store forms and admin forms share some routes ("Translate all"). */
export const requireStoreOrAdmin: RequestHandler = (req, _res, next) => {
  const { user } = authOf(req);
  if (!user.storeId && user.role !== "admin") throw new ForbiddenError();
  next();
};

/** The caller's store, for handlers behind `requireStore`, or Vendora's
 * behind the admin's `asVendora`. */
export function storeOf(req: Parameters<RequestHandler>[0]) {
  const storeId =
    (req.res?.locals.storeId as Types.ObjectId | undefined) ??
    authOf(req).user.storeId;
  if (!storeId) throw new ForbiddenError();
  return storeId;
}
