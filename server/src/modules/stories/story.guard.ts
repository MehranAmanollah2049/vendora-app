import type { RequestHandler } from "express";

import { AppError, ForbiddenError } from "../../lib/errors.js";
import { authOf } from "../../middleware/authenticate.js";
import { Store } from "../stores/store.model.js";

/** Who posts stories (PRD §4.26): a seller for their active store, an admin
 * for Vendora (D26). Sets the store `storeOf` scopes by. Goes after
 * `authenticate`. */
export const requireStoryStore: RequestHandler = async (req, res, next) => {
  const { user } = authOf(req);
  const store = user.storeId
    ? await Store.findById(user.storeId).select("status").lean()
    : user.role === "admin"
      ? await Store.findOne({ isPlatform: true }).select("status").lean()
      : null;
  if (!store) throw new ForbiddenError("You need a store to post stories");
  if (req.method !== "GET" && store.status === "suspended") {
    throw new AppError(
      403,
      "STORE_SUSPENDED",
      "Your store is suspended, so its panel is read-only",
    );
  }
  res.locals.storeId = store._id;
  next();
};
