import { Router } from "express";

import { authenticate, authOf } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { rateLimit } from "../../middleware/rate-limit.js";
import { validate } from "../../middleware/validate.js";
import { checkoutController } from "./order.controller.js";
import { checkoutBody } from "./order.schemas.js";

export const orderRoutes = Router();

// Every unpaid order holds stock, so nobody may make many.
const checkouts = rateLimit(
  { name: "checkout:user", limit: 20, windowSeconds: 15 * 60 },
  (req) => authOf(req).user._id.toHexString(),
);
orderRoutes.post(
  "/checkout",
  noStore,
  authenticate,
  validate({ body: checkoutBody }),
  checkouts,
  checkoutController,
);
