import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import {
  addVariantController,
  catalogController,
  createOffersController,
  dashboardController,
  sellProductController,
  summaryController,
} from "./seller.controller.js";
import { requireStore } from "./seller.guard.js";
import {
  addVariantBody,
  catalogQuery,
  dashboardQuery,
  newOffersBody,
  productParams,
} from "./seller.schemas.js";

/** The seller panel API (PRD §7.3): signed in, with a store. */
export const sellerRoutes = Router();
const seller = [noStore, authenticate, requireStore];

sellerRoutes.get("/seller/summary", ...seller, summaryController);

sellerRoutes.get(
  "/seller/dashboard",
  ...seller,
  validate({ query: dashboardQuery }),
  dashboardController,
);

sellerRoutes.get(
  "/seller/catalog",
  ...seller,
  validate({ query: catalogQuery }),
  catalogController,
);

sellerRoutes.get(
  "/seller/catalog/:id",
  ...seller,
  validate({ params: productParams }),
  sellProductController,
);

sellerRoutes.post(
  "/seller/products/:id/variants",
  ...seller,
  validate({ params: productParams, body: addVariantBody }),
  addVariantController,
);

sellerRoutes.post(
  "/seller/offers",
  ...seller,
  validate({ body: newOffersBody }),
  createOffersController,
);
