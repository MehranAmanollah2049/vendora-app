import type { RequestHandler } from "express";

import { ValidationError } from "../../lib/errors.js";
import { requestLocale } from "../../lib/locale.js";
import { authOf } from "../../middleware/authenticate.js";
import { checkout, toPublicOrder } from "./checkout.service.js";
import {
  checkoutKey,
  type CancelShipmentBody,
  type CheckoutBody,
  type MyOrdersQuery,
  type OrderParams,
} from "./order.schemas.js";
import {
  cancelOrder,
  cancelShipment,
  getOrder,
  listActiveOrders,
  listMyOrders,
  ORDERS_PER_PAGE,
} from "./order.service.js";
import type { DiscountBody } from "../discounts/discount.schemas.js";
import { setOrderCode } from "./order-code.service.js";
import { retryPayment, verifyPayment } from "./payment.service.js";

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

export const cancelShipmentController: RequestHandler = async (req, res) => {
  const { id } = req.params as OrderParams;
  const userId = authOf(req).user._id;
  const { reason } = req.body as CancelShipmentBody;
  const orderId = await cancelShipment(userId, id, reason);
  const order = await getOrder(userId, orderId, requestLocale(req));
  res.json({ data: { order } });
};

export const activeOrdersController: RequestHandler = async (req, res) => {
  const data = await listActiveOrders(authOf(req).user._id, requestLocale(req));
  res.json({ data });
};

export const retryPaymentController: RequestHandler = async (req, res) => {
  const { id } = req.params as OrderParams;
  const data = await retryPayment(authOf(req).user._id, id, requestLocale(req));
  res.json({ data });
};

export const myOrdersController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as MyOrdersQuery;
  const { data, total, counts } = await listMyOrders(
    authOf(req).user._id,
    query,
    requestLocale(req),
  );
  const limit = ORDERS_PER_PAGE;
  res.json({
    data,
    meta: {
      page: query.page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      counts,
    },
  });
};

/** `PUT` puts the body's code on an unpaid order; `DELETE` takes it off. */
export const orderCodeController: RequestHandler = async (req, res) => {
  const { id } = req.params as OrderParams;
  const code = req.method === "PUT" ? (req.body as DiscountBody).code : null;
  await setOrderCode(authOf(req).user._id, id, code);
  res.status(204).end();
};
