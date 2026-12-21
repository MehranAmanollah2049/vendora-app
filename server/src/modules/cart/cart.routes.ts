import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import {
  addItemController,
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
// Guests, so before `authenticate`.
cartRoutes.post(
  "/cart/preview",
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
