import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { requireVerified } from "../../middleware/require-verified.js";
import { validate } from "../../middleware/validate.js";
import {
  storeSettingsController,
  updateStoreController as updateVendoraStoreController,
  addVariantController,
  bulkOffersController,
  catalogController,
  categoryFormController,
  createOffersController,
  deleteOfferController,
  offersController,
  restoreOffersController,
  sellProductController,
  updateOfferController,
  sellerCancelController,
  shipmentController,
  shipmentStatusController,
  shipmentsController as vendoraShipmentsController,
  trackingController,
  trackingNumberController,
  announceCodeController,
  audienceController,
  codeScopeController,
  codesController,
  createCodeController,
  deleteCodeController,
  updateCodeController,
} from "../seller/seller.controller.js";
import {
  storePatchBody,
  addVariantBody,
  bulkOffersBody,
  catalogQuery,
  categoryParams,
  newOffersBody,
  offerParams,
  offerPatchBody,
  offersQuery,
  restoreOffersBody,
  dashboardQuery,
  newProductBody,
  newProductQuery,
  productParams,
  sellerCancelBody,
  shipmentParams,
  shipmentsQuery,
  shipmentStatusBody,
  trackingBody,
  codeParams,
  codePatchBody,
  codeScopeQuery,
  newCodeBody,
  pageQuery,
} from "../seller/seller.schemas.js";
import {
  adjustmentBody,
  auditQuery,
  bannerBody,
  bannerPatch,
  demoResetBody,
  financeLedgerQuery,
  financeSummaryQuery,
  settingsPatch,
  withdrawalsQuery,
  adminStoresQuery,
  adminUsersQuery,
  storePatch,
  userPatch,
  adminBrandsQuery,
  adminRequestsQuery,
  brandBody,
  brandPatch,
  adminOrdersQuery,
  adminProductsQuery,
  adminShipmentsQuery,
  adminSuggestionsQuery,
  colorParams,
  mergeBody,
  categoryBody,
  categoryPatch,
  reorderBody,
  moderationParams,
  moderationPostParams,
  moderationQuery,
  orderParams,
  productEditBody,
  rejectBody,
} from "./admin.schemas.js";
import {
  accountsController,
  adjustmentController,
  approveWithdrawalController,
  auditController,
  bannersController,
  createBannerController,
  deleteBannerController,
  demoResetController,
  financeLedgerController,
  financeSummaryController,
  rejectWithdrawalController,
  reopenWithdrawalController,
  reorderBannersController,
  settingsController,
  updateBannerController,
  updateSettingsController,
  withdrawalsController,
  approveRequestController,
  brandsController,
  createBrandController,
  deleteBrandController,
  rejectRequestController,
  reopenRequestController,
  requestsController,
  updateBrandController,
  approveColorController,
  approvePostController,
  categoriesController,
  createCategoryController,
  deleteCategoryController,
  reorderCategoriesController,
  updateCategoryController,
  hidePostController,
  moderationController,
  rejectPostController,
  reopenPostController,
  showPostController,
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
  sweepController,
  storyGeneratorController,
  runStoriesController,
  resetStoriesController,
  storeController,
  storesController,
  updateStoreController,
  updateUserController,
  userController,
  usersController,
} from "./admin.controller.js";
import { asPlatformCodes, asVendora, requireAdmin } from "./admin.guard.js";
import { audit } from "./audit.middleware.js";

/** The admin panel API (PRD §7.3): signed in as an admin. */
export const adminRoutes = Router();
// Every write lands in the audit log (10P).
const admin = [noStore, authenticate, requireAdmin, audit];

adminRoutes.get("/admin/summary", ...admin, summaryController);
// The dashboard's fallback for lost jobs (PRD §8.2); not an admin's act, so
// not audited.
adminRoutes.post(
  "/admin/jobs/sweep",
  noStore,
  authenticate,
  requireAdmin,
  sweepController,
);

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

// Vendora's own offers (10H): the seller's Sell (9B) and My offers (9D)
// endpoints for the platform store.
const VO = "/admin/vendora";

adminRoutes.get(
  `${VO}/catalog`,
  ...vendora,
  validate({ query: catalogQuery }),
  catalogController,
);

adminRoutes.get(
  `${VO}/catalog/:id`,
  ...vendora,
  validate({ params: productParams }),
  sellProductController,
);

adminRoutes.post(
  `${VO}/products/:id/variants`,
  ...vendora,
  validate({ params: productParams, body: addVariantBody }),
  addVariantController,
);

adminRoutes.post(
  `${VO}/offers`,
  ...vendora,
  validate({ body: newOffersBody }),
  createOffersController,
);

adminRoutes.get(
  `${VO}/offers`,
  ...vendora,
  validate({ query: offersQuery }),
  offersController,
);

adminRoutes.post(
  `${VO}/offers/bulk`,
  ...vendora,
  validate({ body: bulkOffersBody }),
  bulkOffersController,
);

adminRoutes.post(
  `${VO}/offers/restore`,
  ...vendora,
  validate({ body: restoreOffersBody }),
  restoreOffersController,
);

adminRoutes.patch(
  `${VO}/offers/:id`,
  ...vendora,
  validate({ params: offerParams, body: offerPatchBody }),
  updateOfferController,
);

adminRoutes.delete(
  `${VO}/offers/:id`,
  ...vendora,
  validate({ params: offerParams }),
  deleteOfferController,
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

// Reviews & Q&A (10E, PRD §4.15.1).
adminRoutes.get(
  "/admin/moderation/:type",
  ...admin,
  validate({ params: moderationParams, query: moderationQuery }),
  moderationController,
);

for (const [action, handler, body] of [
  ["approve", approvePostController],
  ["reject", rejectPostController, rejectBody],
  ["hide", hidePostController, rejectBody],
  ["show", showPostController],
  ["reopen", reopenPostController],
] as const) {
  adminRoutes.post(
    `/admin/moderation/:type/:id/${action}`,
    ...admin,
    validate({ params: moderationPostParams, ...(body && { body }) }),
    handler,
  );
}

// Catalog → Categories (10F, PRD §3.3).
adminRoutes.get("/admin/categories", ...admin, categoriesController);
adminRoutes.post(
  "/admin/categories",
  ...admin,
  validate({ body: categoryBody }),
  createCategoryController,
);
adminRoutes.post(
  "/admin/categories/reorder",
  ...admin,
  validate({ body: reorderBody }),
  reorderCategoriesController,
);
adminRoutes.patch(
  "/admin/categories/:id",
  ...admin,
  validate({ params: orderParams, body: categoryPatch }),
  updateCategoryController,
);
adminRoutes.delete(
  "/admin/categories/:id",
  ...admin,
  validate({ params: orderParams }),
  deleteCategoryController,
);

// Catalog → Brands (10G, PRD §3.4).
adminRoutes.get(
  "/admin/brands",
  ...admin,
  validate({ query: adminBrandsQuery }),
  brandsController,
);
adminRoutes.post(
  "/admin/brands",
  ...admin,
  validate({ body: brandBody }),
  createBrandController,
);
adminRoutes.patch(
  "/admin/brands/:id",
  ...admin,
  validate({ params: orderParams, body: brandPatch }),
  updateBrandController,
);
adminRoutes.delete(
  "/admin/brands/:id",
  ...admin,
  validate({ params: orderParams }),
  deleteBrandController,
);

// Requests (10I, PRD §4.23).
adminRoutes.get(
  "/admin/requests",
  ...admin,
  validate({ query: adminRequestsQuery }),
  requestsController,
);
for (const [action, handler, body] of [
  ["approve", approveRequestController],
  ["reject", rejectRequestController, rejectBody],
  ["reopen", reopenRequestController],
] as const) {
  adminRoutes.post(
    `/admin/requests/:id/${action}`,
    ...admin,
    validate({ params: orderParams, ...(body && { body }) }),
    handler,
  );
}

// Users (10J, PRD §2.1).
adminRoutes.get(
  "/admin/users",
  ...admin,
  validate({ query: adminUsersQuery }),
  usersController,
);
adminRoutes.get(
  "/admin/users/:id",
  ...admin,
  validate({ params: orderParams }),
  userController,
);
adminRoutes.patch(
  "/admin/users/:id",
  ...admin,
  validate({ params: orderParams, body: userPatch }),
  updateUserController,
);

// Stores (10K, PRD §2.3).
adminRoutes.get(
  "/admin/stores",
  ...admin,
  validate({ query: adminStoresQuery }),
  storesController,
);
adminRoutes.get(
  "/admin/stores/:id",
  ...admin,
  validate({ params: orderParams }),
  storeController,
);
adminRoutes.patch(
  "/admin/stores/:id",
  ...admin,
  validate({ params: orderParams, body: storePatch }),
  updateStoreController,
);

// Platform discount codes (10L): the seller's code endpoints (9H), for
// codes with no store.
const codes = [...admin, asPlatformCodes];
adminRoutes.get(
  "/admin/discount-codes",
  ...codes,
  validate({ query: pageQuery }),
  codesController,
);
adminRoutes.post(
  "/admin/discount-codes",
  ...codes,
  validate({ body: newCodeBody }),
  createCodeController,
);
adminRoutes.get("/admin/discount-codes/audience", ...codes, audienceController);
adminRoutes.get(
  "/admin/discount-codes/scope",
  ...codes,
  validate({ query: codeScopeQuery }),
  codeScopeController,
);
adminRoutes.patch(
  "/admin/discount-codes/:id",
  ...codes,
  validate({ params: codeParams, body: codePatchBody }),
  updateCodeController,
);
adminRoutes.delete(
  "/admin/discount-codes/:id",
  ...codes,
  validate({ params: codeParams }),
  deleteCodeController,
);
adminRoutes.post(
  "/admin/discount-codes/:id/announce",
  ...codes,
  validate({ params: codeParams }),
  announceCodeController,
);

// Finance (10M, PRD §4.25).
adminRoutes.get(
  "/admin/finance/summary",
  ...admin,
  validate({ query: financeSummaryQuery }),
  financeSummaryController,
);
adminRoutes.get(
  "/admin/finance/ledger",
  ...admin,
  validate({ query: financeLedgerQuery }),
  financeLedgerController,
);
adminRoutes.get("/admin/finance/accounts", ...admin, accountsController);
adminRoutes.get(
  "/admin/withdrawals",
  ...admin,
  validate({ query: withdrawalsQuery }),
  withdrawalsController,
);
for (const [action, handler, body] of [
  ["approve", approveWithdrawalController],
  ["reject", rejectWithdrawalController, rejectBody],
  ["reopen", reopenWithdrawalController],
] as const) {
  adminRoutes.post(
    `/admin/withdrawals/:id/${action}`,
    ...admin,
    validate({ params: orderParams, ...(body && { body }) }),
    handler,
  );
}
adminRoutes.post(
  "/admin/adjustments",
  ...admin,
  validate({ body: adjustmentBody }),
  adjustmentController,
);

// Home content (10N).
adminRoutes.get("/admin/banners", ...admin, bannersController);
adminRoutes.post(
  "/admin/banners",
  ...admin,
  validate({ body: bannerBody }),
  createBannerController,
);
adminRoutes.post(
  "/admin/banners/reorder",
  ...admin,
  validate({ body: reorderBody }),
  reorderBannersController,
);
adminRoutes.patch(
  "/admin/banners/:id",
  ...admin,
  validate({ params: orderParams, body: bannerPatch }),
  updateBannerController,
);
adminRoutes.delete(
  "/admin/banners/:id",
  ...admin,
  validate({ params: orderParams }),
  deleteBannerController,
);

// Settings (10O, PRD §3.22) and Vendora's own store settings (PRD D26).
adminRoutes.get("/admin/settings", ...admin, settingsController);
adminRoutes.patch(
  "/admin/settings",
  ...admin,
  validate({ body: settingsPatch }),
  requireVerified(),
  updateSettingsController,
);
adminRoutes.get("/admin/vendora/store", ...vendora, storeSettingsController);
adminRoutes.get("/admin/stories/generator", ...admin, storyGeneratorController);
adminRoutes.post(
  "/admin/stories/generator/run",
  ...admin,
  runStoriesController,
);
adminRoutes.post(
  "/admin/stories/generator/reset",
  ...admin,
  resetStoriesController,
);
adminRoutes.patch(
  "/admin/vendora/store",
  ...vendora,
  validate({ body: storePatchBody }),
  requireVerified(),
  updateVendoraStoreController,
);
adminRoutes.post(
  "/admin/demo/reset",
  ...admin,
  validate({ body: demoResetBody }),
  demoResetController,
);

// Audit log (10P).
adminRoutes.get(
  "/admin/audit-log",
  ...admin,
  validate({ query: auditQuery }),
  auditController,
);
