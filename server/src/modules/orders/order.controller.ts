import type { RequestHandler } from "express";

import { ValidationError } from "../../lib/errors.js";
import { requestLocale } from "../../lib/locale.js";
import { authOf } from "../../middleware/authenticate.js";
import { checkoutKey, type CheckoutBody } from "./order.schemas.js";
import { checkout } from "./checkout.service.js";

const KEY_HEADER = "Idempotency-Key";

export const checkoutController: RequestHandler = async (req, res) => {
  const key = checkoutKey.safeParse(req.get(KEY_HEADER));
  if (!key.success) {
    throw new ValidationError({ [KEY_HEADER]: "Must be a UUID" });
  }
  const order = await checkout(
    authOf(req).user._id,
    key.data,
    req.body as CheckoutBody,
    requestLocale(req),
  );
  res.status(201).json({ data: { order } });
};
