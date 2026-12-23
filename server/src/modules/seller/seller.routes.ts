import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { authOf } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { rateLimit } from "../../middleware/rate-limit.js";
import { validate } from "../../middleware/validate.js";
import {
  addVariantController,
  bulkOffersController,
  catalogController,
  categoryFormController,
  createOffersController,
  createProductController,
  dashboardController,
  deleteOfferController,
  offersController,
  resubmitController,
  sellProductController,
  submissionController,
  submissionsController,
  suggestController,
  suggestionsController,
  summaryController,
  restoreOffersController,
  translateController,
  updateOfferController,
} from "./seller.controller.js";
import { requireStore, requireStoreOrAdmin } from "./seller.guard.js";
import {
  addVariantBody,
  bulkOffersBody,
  catalogQuery,
  categoryParams,
  dashboardQuery,
  newOffersBody,
  newProductBody,
  newProductQuery,
  offerParams,
  offerPatchBody,
  offersQuery,
  pageQuery,
  productParams,
  restoreOffersBody,
  suggestionBody,
  translateBody,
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

sellerRoutes.get(
  "/seller/offers",
  ...seller,
  validate({ query: offersQuery }),
  offersController,
);

sellerRoutes.post(
  "/seller/offers/bulk",
  ...seller,
  validate({ body: bulkOffersBody }),
  bulkOffersController,
);

sellerRoutes.post(
  "/seller/offers/restore",
  ...seller,
  validate({ body: restoreOffersBody }),
  restoreOffersController,
);

sellerRoutes.patch(
  "/seller/offers/:id",
  ...seller,
  validate({ params: offerParams, body: offerPatchBody }),
  updateOfferController,
);

sellerRoutes.delete(
  "/seller/offers/:id",
  ...seller,
  validate({ params: offerParams }),
  deleteOfferController,
);

sellerRoutes.get(
  "/seller/categories/:slug",
  ...seller,
  validate({ params: categoryParams }),
  categoryFormController,
);

sellerRoutes.post(
  "/seller/products",
  ...seller,
  validate({ query: newProductQuery, body: newProductBody }),
  createProductController,
);

sellerRoutes.get(
  "/seller/products",
  ...seller,
  validate({ query: pageQuery }),
  submissionsController,
);

sellerRoutes.get(
  "/seller/products/:id",
  ...seller,
  validate({ params: productParams }),
  submissionController,
);

sellerRoutes.patch(
  "/seller/products/:id",
  ...seller,
  validate({ params: productParams, body: newProductBody }),
  resubmitController,
);

sellerRoutes.post(
  "/seller/products/:id/suggestions",
  ...seller,
  validate({ params: productParams, body: suggestionBody }),
  suggestController,
);

sellerRoutes.get(
  "/seller/suggestions",
  ...seller,
  validate({ query: pageQuery }),
  suggestionsController,
);

// "Translate all" on seller and admin forms (PRD §4.20): 20 an hour each.
sellerRoutes.post(
  "/translate",
  noStore,
  authenticate,
  requireStoreOrAdmin,
  validate({ body: translateBody }),
  rateLimit(
    { name: "translate:user", limit: 20, windowSeconds: 60 * 60 },
    (req) => authOf(req).user._id.toHexString(),
  ),
  translateController,
);
