import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import {
  createAddressController,
  deleteAddressController,
  listAddressesController,
  setDefaultAddressController,
  updateAddressController,
} from "./address.controller.js";
import { addressBody, addressParams } from "./address.schemas.js";

export const addressRoutes = Router();

addressRoutes.use("/addresses", noStore, authenticate);

addressRoutes
  .route("/addresses")
  .get(listAddressesController)
  .post(validate({ body: addressBody }), createAddressController);
addressRoutes
  .route("/addresses/:id")
  .patch(
    validate({ params: addressParams, body: addressBody }),
    updateAddressController,
  )
  .delete(validate({ params: addressParams }), deleteAddressController);
addressRoutes.post(
  "/addresses/:id/default",
  validate({ params: addressParams }),
  setDefaultAddressController,
);
