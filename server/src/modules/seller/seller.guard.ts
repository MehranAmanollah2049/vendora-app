import type { RequestHandler } from "express";

import { ForbiddenError } from "../../lib/errors.js";
import { authOf } from "../../middleware/authenticate.js";

/** Every `/seller` route (PRD §2): the caller must own a store. Goes after
 * `authenticate`; services then scope by `storeOf(req)`. */
export const requireStore: RequestHandler = (req, _res, next) => {
  if (!authOf(req).user.storeId) {
    throw new ForbiddenError("You need a store to use the seller panel");
  }
  next();
};

/** The caller's store, for handlers behind `requireStore`. */
export function storeOf(req: Parameters<RequestHandler>[0]) {
  const { storeId } = authOf(req).user;
  if (!storeId) throw new ForbiddenError();
  return storeId;
}
