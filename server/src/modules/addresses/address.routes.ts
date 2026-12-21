import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import {
  createAddressController,
  listAddressesController,
  updateAddressController,
} from "./address.controller.js";
import { addressBody, addressParams } from "./address.schemas.js";

export const addressRoutes = Router();

addressRoutes.use("/addresses", noStore, authenticate);

addressRoutes
  .route("/addresses")
  .get(listAddressesController)
  .post(validate({ body: addressBody }), createAddressController);
addressRoutes.patch(
  "/addresses/:id",
  validate({ params: addressParams, body: addressBody }),
  updateAddressController,
);
