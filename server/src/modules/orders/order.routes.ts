import { Router } from "express";

import { authenticate, authOf } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { rateLimit } from "../../middleware/rate-limit.js";
import { validate } from "../../middleware/validate.js";
import {
  activeOrdersController,
  cancelOrderController,
  checkoutController,
  getOrderController,
  verifyPaymentController,
} from "./order.controller.js";
import { checkoutBody, orderParams } from "./order.schemas.js";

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

// Each one asks the payment provider, which has its own limit.
const verifications = rateLimit(
  { name: "verify-payment:user", limit: 60, windowSeconds: 15 * 60 },
  (req) => authOf(req).user._id.toHexString(),
);
orderRoutes.post(
  "/orders/:id/payment/verify",
  noStore,
  authenticate,
  validate({ params: orderParams }),
  verifications,
  verifyPaymentController,
);

orderRoutes.get(
  "/orders/:id",
  noStore,
  authenticate,
  validate({ params: orderParams }),
  getOrderController,
);

orderRoutes.post(
  "/orders/:id/cancel",
  noStore,
  authenticate,
  validate({ params: orderParams }),
  cancelOrderController,
);

orderRoutes.get(
  "/me/active-orders",
  noStore,
  authenticate,
  activeOrdersController,
);
