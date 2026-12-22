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
import { cancelOrder, getOrder, listActiveOrders } from "./order.service.js";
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

export const getOrderController: RequestHandler = async (req, res) => {
  const { id } = req.params as OrderParams;
  const order = await getOrder(authOf(req).user._id, id, requestLocale(req));
  res.json({ data: { order } });
};

export const cancelOrderController: RequestHandler = async (req, res) => {
  const { id } = req.params as OrderParams;
  const order = await cancelOrder(authOf(req).user._id, id);
  res.json({ data: { order: toPublicOrder(order) } });
};

export const activeOrdersController: RequestHandler = async (req, res) => {
  const data = await listActiveOrders(authOf(req).user._id, requestLocale(req));
  res.json({ data });
};
