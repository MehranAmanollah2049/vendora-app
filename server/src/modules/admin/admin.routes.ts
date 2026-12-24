import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import {
  categoryFormController,
  sellerCancelController,
  shipmentController,
  shipmentStatusController,
  shipmentsController as vendoraShipmentsController,
  trackingController,
  trackingNumberController,
} from "../seller/seller.controller.js";
import {
  categoryParams,
  dashboardQuery,
  newProductBody,
  newProductQuery,
  productParams,
  sellerCancelBody,
  shipmentParams,
  shipmentsQuery,
  shipmentStatusBody,
  trackingBody,
} from "../seller/seller.schemas.js";
import {
  adminOrdersQuery,
  adminProductsQuery,
  adminShipmentsQuery,
  adminSuggestionsQuery,
  colorParams,
  mergeBody,
  orderParams,
  productEditBody,
  rejectBody,
} from "./admin.schemas.js";
import {
  approveColorController,
  approveSuggestionController,
  rejectSuggestionController,
  reopenSuggestionController,
  suggestionsController,
  approveProductController,
  createProductController,
  dashboardController,
  editProductController,
  hideProductController,
  mergeProductController,
  productController,
  productsController,
  rejectColorController,
  rejectProductController,
  reopenColorController,
  reopenProductController,
  unhideProductController,
  orderController,
  ordersController,
  shipmentsController,
  summaryController,
} from "./admin.controller.js";
import { asVendora, requireAdmin } from "./admin.guard.js";

/** The admin panel API (PRD §7.3): signed in as an admin. */
export const adminRoutes = Router();
const admin = [noStore, authenticate, requireAdmin];

adminRoutes.get("/admin/summary", ...admin, summaryController);

adminRoutes.get(
  "/admin/dashboard",
  ...admin,
  validate({ query: dashboardQuery }),
  dashboardController,
);

adminRoutes.get(
  "/admin/orders",
  ...admin,
  validate({ query: adminOrdersQuery }),
  ordersController,
);

adminRoutes.get(
  "/admin/orders/:id",
  ...admin,
  validate({ params: orderParams }),
  orderController,
);

adminRoutes.get(
  "/admin/shipments",
  ...admin,
  validate({ query: adminShipmentsQuery }),
  shipmentsController,
);

// Vendora's own shipments: the seller's endpoints (9F) for the platform store.
const vendora = [...admin, asVendora];
const V = "/admin/vendora/shipments";

adminRoutes.get(
  V,
  ...vendora,
  validate({ query: shipmentsQuery }),
  vendoraShipmentsController,
);

adminRoutes.get(
  `${V}/:id`,
  ...vendora,
  validate({ params: shipmentParams }),
  shipmentController,
);

adminRoutes.post(
  `${V}/:id/status`,
  ...vendora,
  validate({ params: shipmentParams, body: shipmentStatusBody }),
  shipmentStatusController,
);

adminRoutes.patch(
  `${V}/:id/tracking`,
  ...vendora,
  validate({ params: shipmentParams, body: trackingBody }),
  trackingController,
);

adminRoutes.post(
  `${V}/:id/cancel`,
  ...vendora,
  validate({ params: shipmentParams, body: sellerCancelBody }),
  sellerCancelController,
);

adminRoutes.get(
  "/admin/vendora/tracking-number",
  ...admin,
  trackingNumberController,
);

// Catalog → Products (10C, PRD §4.1).
const P = "/admin/products";

adminRoutes.get(
  P,
  ...admin,
  validate({ query: adminProductsQuery }),
  productsController,
);

adminRoutes.get(
  `${P}/:id`,
  ...admin,
  validate({ params: productParams }),
  productController,
);

// The seller wizard, for Vendora (PRD D26): its form and the new product.
adminRoutes.get(
  "/admin/categories/:slug/form",
  ...admin,
  validate({ params: categoryParams }),
  categoryFormController,
);

adminRoutes.post(
  P,
  ...vendora,
  validate({ query: newProductQuery, body: newProductBody }),
  createProductController,
);

adminRoutes.patch(
  `${P}/:id`,
  ...admin,
  validate({ params: productParams, body: productEditBody }),
  editProductController,
);

for (const [action, handler, body] of [
  ["approve", approveProductController],
  ["reject", rejectProductController, rejectBody],
  ["hide", hideProductController],
  ["unhide", unhideProductController],
  ["merge", mergeProductController, mergeBody],
  ["reopen", reopenProductController],
] as const) {
  adminRoutes.post(
    `${P}/:id/${action}`,
    ...admin,
    validate({ params: productParams, ...(body && { body }) }),
    handler,
  );
}

adminRoutes.post(
  `${P}/:id/colors/:value/approve`,
  ...admin,
  validate({ params: colorParams }),
  approveColorController,
  approveSuggestionController,
  rejectSuggestionController,
  reopenSuggestionController,
  suggestionsController,
);

adminRoutes.post(
  `${P}/:id/colors/:value/reject`,
  ...admin,
  validate({ params: colorParams }),
  rejectColorController,
);

adminRoutes.post(
  `${P}/:id/colors/:value/reopen`,
  ...admin,
  validate({ params: colorParams }),
  reopenColorController,
);

// Catalog → Edit suggestions (10D, PRD §4.1.2).
adminRoutes.get(
  "/admin/suggestions",
  ...admin,
  validate({ query: adminSuggestionsQuery }),
  suggestionsController,
);

for (const [action, handler, body] of [
  ["approve", approveSuggestionController],
  ["reject", rejectSuggestionController, rejectBody],
  ["reopen", reopenSuggestionController],
] as const) {
  adminRoutes.post(
    `/admin/suggestions/:id/${action}`,
    ...admin,
    validate({ params: orderParams, ...(body && { body }) }),
    handler,
  );
}
