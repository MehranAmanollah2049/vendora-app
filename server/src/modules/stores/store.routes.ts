import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import { listProductsQuery } from "../catalog/product-list.schemas.js";
import { listStoresQuery } from "./store-list.schemas.js";
import {
  getStoreController,
  likedStoresController,
  likeStoreController,
  listStoreProductsController,
  listStoresController,
} from "./store.controller.js";

export const storeRoutes = Router();

storeRoutes.get(
  "/stores",
  validate({ query: listStoresQuery }),
  listStoresController,
);
storeRoutes.get("/stores/:slug", getStoreController);
storeRoutes.get(
  "/stores/:slug/products",
  validate({ query: listProductsQuery }),
  listStoreProductsController,
);
storeRoutes
  .route("/stores/:slug/like")
  .all(noStore, authenticate)
  .put(likeStoreController)
  .delete(likeStoreController);
storeRoutes.get(
  "/me/store-likes",
  noStore,
  authenticate,
  likedStoresController,
);
