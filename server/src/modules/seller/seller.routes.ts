import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { authOf } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { rateLimit } from "../../middleware/rate-limit.js";
import { requireVerified } from "../../middleware/require-verified.js";
import { validate } from "../../middleware/validate.js";
import {
  addVariantController,
  announceCodeController,
  audienceController,
  codeScopeController,
  codesController,
  createCodeController,
  deleteCodeController,
  updateCodeController,
  bulkOffersController,
  catalogController,
  categoryFormController,
  createOffersController,
  createProductController,
  dashboardController,
  earningsController,
  ledgerController,
  requestWithdrawalController,
  withdrawalsController,
  deleteOfferController,
  offersController,
  resubmitController,
  sellerCancelController,
  shipmentController,
  shipmentsController,
  shipmentStatusController,
  trackingController,
  trackingNumberController,
  sellProductController,
  storeSettingsController,
  updateStoreController,
  submissionController,
  submissionsController,
  suggestController,
  suggestionsController,
  summaryController,
  restoreOffersController,
  reportController,
  sellerQuestionsController,
  sellerReviewsController,
  translateController,
  updateOfferController,
} from "./seller.controller.js";
import { requireStore, requireStoreOrAdmin } from "./seller.guard.js";
import {
  addVariantBody,
  codeParams,
  codePatchBody,
  codeScopeQuery,
  newCodeBody,
  bulkOffersBody,
  catalogQuery,
  categoryParams,
  dashboardQuery,
  ledgerQuery,
  withdrawalBody,
  newOffersBody,
  newProductBody,
  newProductQuery,
  offerParams,
  offerPatchBody,
  offersQuery,
  pageQuery,
  productParams,
  reportBody,
  restoreOffersBody,
  sellerQuestionsQuery,
  sellerReviewsQuery,
  sellerCancelBody,
  shipmentParams,
  shipmentsQuery,
  shipmentStatusBody,
  storePatchBody,
  trackingBody,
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

sellerRoutes.get(
  "/seller/shipments",
  ...seller,
  validate({ query: shipmentsQuery }),
  shipmentsController,
);

sellerRoutes.get(
  "/seller/shipments/:id",
  ...seller,
  validate({ params: shipmentParams }),
  shipmentController,
);

sellerRoutes.post(
  "/seller/shipments/:id/status",
  ...seller,
  validate({ params: shipmentParams, body: shipmentStatusBody }),
  shipmentStatusController,
);

sellerRoutes.patch(
  "/seller/shipments/:id/tracking",
  ...seller,
  validate({ params: shipmentParams, body: trackingBody }),
  trackingController,
);

sellerRoutes.post(
  "/seller/shipments/:id/cancel",
  ...seller,
  validate({ params: shipmentParams, body: sellerCancelBody }),
  sellerCancelController,
);

sellerRoutes.get(
  "/seller/tracking-number",
  ...seller,
  trackingNumberController,
);

sellerRoutes.get("/seller/earnings", ...seller, earningsController);

sellerRoutes.get(
  "/seller/earnings/ledger",
  ...seller,
  validate({ query: ledgerQuery }),
  ledgerController,
);

sellerRoutes.get(
  "/seller/withdrawals",
  ...seller,
  validate({ query: pageQuery }),
  withdrawalsController,
);

sellerRoutes.post(
  "/seller/withdrawals",
  ...seller,
  validate({ body: withdrawalBody }),
  requireVerified(),
  requestWithdrawalController,
);

sellerRoutes.get(
  "/seller/discount-codes",
  ...seller,
  validate({ query: pageQuery }),
  codesController,
);

sellerRoutes.post(
  "/seller/discount-codes",
  ...seller,
  validate({ body: newCodeBody }),
  createCodeController,
);

sellerRoutes.get(
  "/seller/discount-codes/audience",
  ...seller,
  audienceController,
);

sellerRoutes.get(
  "/seller/discount-codes/scope",
  ...seller,
  validate({ query: codeScopeQuery }),
  codeScopeController,
);

sellerRoutes.patch(
  "/seller/discount-codes/:id",
  ...seller,
  validate({ params: codeParams, body: codePatchBody }),
  updateCodeController,
);

sellerRoutes.delete(
  "/seller/discount-codes/:id",
  ...seller,
  validate({ params: codeParams }),
  deleteCodeController,
);

sellerRoutes.post(
  "/seller/discount-codes/:id/announce",
  ...seller,
  validate({ params: codeParams }),
  announceCodeController,
);

sellerRoutes.get(
  "/seller/reviews",
  ...seller,
  validate({ query: sellerReviewsQuery }),
  sellerReviewsController,
);

sellerRoutes.get(
  "/seller/questions",
  ...seller,
  validate({ query: sellerQuestionsQuery }),
  sellerQuestionsController,
);

sellerRoutes.post(
  "/seller/reports",
  ...seller,
  validate({ body: reportBody }),
  reportController,
);

sellerRoutes.get("/seller/store", ...seller, storeSettingsController);

sellerRoutes.patch(
  "/seller/store",
  ...seller,
  validate({ body: storePatchBody }),
  requireVerified(),
  updateStoreController,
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
