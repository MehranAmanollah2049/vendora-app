import type { RequestHandler } from "express";

import { ForbiddenError } from "../../lib/errors.js";
import { authOf } from "../../middleware/authenticate.js";

/** Every `/admin` route (PRD §2): the caller must be an admin. Goes after
 * `authenticate`. */
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (authOf(req).user.role !== "admin") {
    throw new ForbiddenError("Only admins can use the admin panel");
  }
  next();
};
