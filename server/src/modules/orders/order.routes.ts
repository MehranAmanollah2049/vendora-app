import { Router } from "express";

import { authenticate, authOf } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { rateLimit } from "../../middleware/rate-limit.js";
import { requireVerified } from "../../middleware/require-verified.js";
import { validate } from "../../middleware/validate.js";
import { discountBody } from "../discounts/discount.schemas.js";
import {
  activeOrdersController,
  cancelOrderController,
  cancelShipmentController,
  checkoutController,
  getOrderController,
  myOrdersController,
  orderCodeController,
  retryPaymentController,
  verifyPaymentController,
} from "./order.controller.js";
import {
  cancelShipmentBody,
  checkoutBody,
  myOrdersQuery,
  orderParams,
} from "./order.schemas.js";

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
  requireVerified(),
  checkouts,
  checkoutController,
);

// Each one asks the payment provider, which has its own limit: verify and
// retry share it.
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
orderRoutes.post(
  "/orders/:id/payment/retry",
  noStore,
  authenticate,
  validate({ params: orderParams }),
  requireVerified(),
  verifications,
  retryPaymentController,
);

// The cart's code check shares its limit: codes can't be guessed here instead.
const codes = rateLimit(
  { name: "discount:user", limit: 60, windowSeconds: 15 * 60 },
  (req) => authOf(req).user._id.toHexString(),
);
orderRoutes.put(
  "/orders/:id/discount",
  noStore,
  authenticate,
  validate({ params: orderParams, body: discountBody }),
  codes,
  orderCodeController,
);
orderRoutes.delete(
  "/orders/:id/discount",
  noStore,
  authenticate,
  validate({ params: orderParams }),
  orderCodeController,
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
  cancelShipmentController,
);

orderRoutes.post(
  "/shipments/:id/cancel",
  noStore,
  authenticate,
  validate({ params: orderParams, body: cancelShipmentBody }),
  cancelShipmentController,
);

orderRoutes.get(
  "/me/active-orders",
  noStore,
  authenticate,
  activeOrdersController,
);

orderRoutes.get(
  "/me/orders",
  noStore,
  authenticate,
  validate({ query: myOrdersQuery }),
  myOrdersController,
);
