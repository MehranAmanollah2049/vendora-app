import type { Request, RequestHandler, Response } from "express";

import { requestLocale } from "../../lib/locale.js";
import { authOf } from "../../middleware/authenticate.js";
import type { DiscountBody } from "../discounts/discount.schemas.js";
import type {
  AddItemBody,
  GuestCartBody,
  OfferParams,
  QtyBody,
} from "./cart.schemas.js";
import {
  addItem,
  discountCart,
  getCart,
  mergeCart,
  moveToCart,
  previewCart,
  removeItem,
  saveForLater,
  setQty,
} from "./cart.service.js";

const me = (req: Request) => authOf(req).user._id;
const offerOf = (req: Request) => (req.params as OfferParams).offerId;

/** Every change answers with the whole cart: the totals moved with it. */
const sendCart = async (req: Request, res: Response) => {
  res.json({ data: await getCart(me(req), requestLocale(req)) });
};

export const getCartController: RequestHandler = sendCart;

export const previewCartController: RequestHandler = async (req, res) => {
  const body = req.body as GuestCartBody;
  res.json({ data: await previewCart(body, requestLocale(req)) });
};

export const addItemController: RequestHandler = async (req, res) => {
  const { offerId, qty } = req.body as AddItemBody;
  await addItem(me(req), offerId, qty);
  await sendCart(req, res);
};

export const setQtyController: RequestHandler = async (req, res) => {
  await setQty(me(req), offerOf(req), (req.body as QtyBody).qty);
  await sendCart(req, res);
};

export const removeItemController: RequestHandler = async (req, res) => {
  await removeItem(me(req), offerOf(req));
  await sendCart(req, res);
};

export const mergeCartController: RequestHandler = async (req, res) => {
  await mergeCart(me(req), req.body as GuestCartBody);
  await sendCart(req, res);
};

export const saveForLaterController: RequestHandler = async (req, res) => {
  await saveForLater(me(req), offerOf(req));
  await sendCart(req, res);
};

export const moveToCartController: RequestHandler = async (req, res) => {
  await moveToCart(me(req), offerOf(req), (req.body as QtyBody).qty);
  await sendCart(req, res);
};

export const discountController: RequestHandler = async (req, res) => {
  const { code } = req.body as DiscountBody;
  res.json({ data: await discountCart(me(req), code) });
};
