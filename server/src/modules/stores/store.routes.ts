import { Router } from "express";

import { validate } from "../../middleware/validate.js";
import { listStoresQuery } from "./store-list.schemas.js";
import { listStoresController } from "./store.controller.js";

export const storeRoutes = Router();

storeRoutes.get(
  "/stores",
  validate({ query: listStoresQuery }),
  listStoresController,
);
