import type { Request, RequestHandler } from "express";

import { assertVerified } from "../modules/auth/step-up.service.js";
import { authOf } from "./authenticate.js";

/** After `authenticate` and `validate`: a sensitive action needs a recent
 * 2FA or passkey check (PRD §5), unless `skip` says this request isn't one. */
export const requireVerified =
  (skip?: (req: Request) => boolean): RequestHandler =>
  async (req, _res, next) => {
    if (!skip?.(req)) {
      const { user, session } = authOf(req);
      await assertVerified(user, session);
    }
    next();
  };
