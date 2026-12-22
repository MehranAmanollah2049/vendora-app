import type { RequestHandler } from "express";

import { ValidationError } from "../../lib/errors.js";
import { requestLocale } from "../../lib/locale.js";
import { authOf } from "../../middleware/authenticate.js";
import { checkout, toPublicOrder } from "./checkout.service.js";
import {
  checkoutKey,
  type CheckoutBody,
  type OrderParams,
} from "./order.schemas.js";
import { verifyPayment } from "./payment.service.js";

const KEY_HEADER = "Idempotency-Key";

export const checkoutController: RequestHandler = async (req, res) => {
  const key = checkoutKey.safeParse(req.get(KEY_HEADER));
  if (!key.success) {
    throw new ValidationError({ [KEY_HEADER]: "Must be a UUID" });
  }
  const data = await checkout(
    authOf(req).user._id,
    key.data,
    req.body as CheckoutBody,
    requestLocale(req),
  );
  res.status(201).json({ data });
};

export const verifyPaymentController: RequestHandler = async (req, res) => {
  const { id } = req.params as OrderParams;
  const order = await verifyPayment(authOf(req).user._id, id);
  res.json({ data: { order: toPublicOrder(order) } });
};
