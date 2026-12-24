import type { RequestHandler } from "express";

import { ForbiddenError, NotFoundError } from "../../lib/errors.js";
import { authOf } from "../../middleware/authenticate.js";
import { Store } from "../stores/store.model.js";

/** Every `/admin` route (PRD §2): the caller must be an admin. Goes after
 * `authenticate`. */
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (authOf(req).user.role !== "admin") {
    throw new ForbiddenError("Only admins can use the admin panel");
  }
  next();
};

/** Vendora's own shipments (PRD D26): the seller handlers, scoped to the
 * platform store through `storeOf`. Goes after `requireAdmin`. */
export const asVendora: RequestHandler = async (_req, res, next) => {
  const vendora = await Store.findOne({ isPlatform: true })
    .select("_id")
    .lean();
  if (!vendora) throw new NotFoundError("Vendora store not found");
  res.locals.storeId = vendora._id;
  next();
};

/** Platform discount codes (10L): the seller's code handlers, for codes with
 * no store. Goes after `requireAdmin`. */
export const asPlatformCodes: RequestHandler = (_req, res, next) => {
  res.locals.platformCodes = true;
  next();
};
