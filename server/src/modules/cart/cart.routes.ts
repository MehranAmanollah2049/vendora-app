import { Router } from "express";

import { authenticate, authOf } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { rateLimit } from "../../middleware/rate-limit.js";
import { validate } from "../../middleware/validate.js";
import { discountBody } from "../discounts/discount.schemas.js";
import {
  addItemController,
  discountController,
  getCartController,
  mergeCartController,
  moveToCartController,
  previewCartController,
  removeItemController,
  saveForLaterController,
  setQtyController,
} from "./cart.controller.js";
import {
  addItemBody,
  guestCartBody,
  offerParams,
  qtyBody,
} from "./cart.schemas.js";

export const cartRoutes = Router();

cartRoutes.use("/cart", noStore);
// Guests, so before `authenticate`: counted per IP instead of per user.
cartRoutes.post(
  "/cart/preview",
  rateLimit({ name: "cart-preview:ip", limit: 60, windowSeconds: 60 }),
  validate({ body: guestCartBody }),
  previewCartController,
);
cartRoutes.use("/cart", authenticate);

cartRoutes.get("/cart", getCartController);
cartRoutes.post(
  "/cart/items",
  validate({ body: addItemBody }),
  addItemController,
);
cartRoutes
  .route("/cart/items/:offerId")
  .patch(validate({ params: offerParams, body: qtyBody }), setQtyController)
  .delete(validate({ params: offerParams }), removeItemController);
cartRoutes.post(
  "/cart/merge",
  validate({ body: guestCartBody }),
  mergeCartController,
);
cartRoutes.post(
  "/cart/items/:offerId/save",
  validate({ params: offerParams }),
  saveForLaterController,
);
cartRoutes.post(
  "/cart/saved/:offerId/move",
  validate({ params: offerParams, body: qtyBody }),
  moveToCartController,
);

// Nobody finds the codes by trying.
const codes = rateLimit(
  { name: "discount:user", limit: 60, windowSeconds: 15 * 60 },
  (req) => authOf(req).user._id.toHexString(),
);
cartRoutes.post(
  "/cart/discount",
  validate({ body: discountBody }),
  codes,
  discountController,
);
