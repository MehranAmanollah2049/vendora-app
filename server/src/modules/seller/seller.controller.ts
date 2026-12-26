import type { RequestHandler } from "express";

import { ValidationError } from "../../lib/errors.js";
import { requestLocale } from "../../lib/locale.js";
import { authOf } from "../../middleware/authenticate.js";
import { sellerDashboard, sellerSummary } from "./dashboard.service.js";
import {
  getStoreSettings,
  updateStoreSettings,
} from "./store-settings.service.js";
import {
  categoryForm,
  createProduct,
  resubmitProduct,
  translateFields,
} from "./new-product.service.js";
import {
  bulkOffers,
  deleteOffer,
  listOffers,
  OFFERS_PER_PAGE,
  restoreOffers,
  updateOffer,
} from "./offers.service.js";
import {
  advanceShipment,
  generateTrackingNumber,
  setTracking,
} from "../orders/shipment.service.js";
import { cancelPaidShipment } from "../orders/order.service.js";
import { depositKey } from "../wallet/wallet.schemas.js";
import {
  getEarnings,
  LEDGER_PER_PAGE,
  listLedger,
  listWithdrawals,
  requestWithdrawal,
  WITHDRAWALS_PER_PAGE,
} from "./earnings.service.js";
import {
  announceCode,
  audienceSize,
  codeScope,
  CODES_PER_PAGE,
  createCode,
  deleteCode,
  listCodes,
  updateCode,
} from "./codes.service.js";
import {
  listSellerQuestions,
  listSellerReviews,
  reportPost,
} from "./posts.service.js";
import { storeOf } from "./seller.guard.js";
import {
  getShipment,
  listShipments,
  SHIPMENTS_PER_PAGE,
} from "./shipments.service.js";
import type {
  AddVariantInput,
  CodePatch,
  CodeScopeQuery,
  NewCodeInput,
  BulkOffersInput,
  CatalogQuery,
  DashboardQuery,
  LedgerQuery,
  WithdrawalInput,
  NewOffersInput,
  NewProductInput,
  OfferPatch,
  OffersQuery,
  PageQuery,
  ReportInput,
  SellerQuestionsQuery,
  SellerReviewsQuery,
  RestoreOffersInput,
  SellerCancelBody,
  ShipmentsQuery,
  ShipmentStatusBody,
  TrackingBody,
  SuggestionInput,
  TranslateInput,
  StorePatch,
} from "./seller.schemas.js";
import {
  editableSubmission,
  listSubmissions,
  listSuggestions,
  productTabCounts,
  PRODUCTS_PER_PAGE,
  suggestEdit,
} from "./submissions.service.js";
import {
  addVariant,
  createOffers,
  searchCatalog,
  sellProduct,
} from "./sell.service.js";

export const summaryController: RequestHandler = async (req, res) => {
  res.json({ data: await sellerSummary(storeOf(req)) });
};

export const dashboardController: RequestHandler = async (req, res) => {
  const { days } = req.query as unknown as DashboardQuery;
  res.json({
    data: await sellerDashboard(storeOf(req), days, requestLocale(req)),
  });
};

export const catalogController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as CatalogQuery;
  res.json({
    data: await searchCatalog(storeOf(req), query, requestLocale(req)),
  });
};

export const sellProductController: RequestHandler = async (req, res) => {
  res.json({
    data: await sellProduct(
      storeOf(req),
      req.params.id as string,
      requestLocale(req),
    ),
  });
};

export const addVariantController: RequestHandler = async (req, res) => {
  res.status(201).json({
    data: await addVariant(
      authOf(req).user,
      storeOf(req),
      req.params.id as string,
      req.body as AddVariantInput,
    ),
  });
};

export const createOffersController: RequestHandler = async (req, res) => {
  res.status(201).json({
    data: await createOffers(storeOf(req), req.body as NewOffersInput),
  });
};

export const categoryFormController: RequestHandler = async (req, res) => {
  res.json({
    data: await categoryForm(req.params.slug as string, requestLocale(req)),
  });
};

/** `dryRun=1` answers `{ data: null, meta: { possibleDuplicates } }`. */
export const createProductController: RequestHandler = async (req, res) => {
  const dryRun = req.query.dryRun === "1";
  const { product, possibleDuplicates } = await createProduct(
    authOf(req).user,
    storeOf(req),
    req.body as NewProductInput,
    dryRun,
    requestLocale(req),
  );
  res
    .status(dryRun ? 200 : 201)
    .json({ data: product, meta: { possibleDuplicates } });
};

export const translateController: RequestHandler = async (req, res) => {
  const { fields } = req.body as TranslateInput;
  res.json({ data: await translateFields(fields) });
};

export const offersController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as OffersQuery;
  const { data, total, counts } = await listOffers(
    storeOf(req),
    query,
    requestLocale(req),
  );
  const limit = OFFERS_PER_PAGE;
  res.json({
    data,
    meta: {
      page: query.page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      counts,
    },
  });
};

export const updateOfferController: RequestHandler = async (req, res) => {
  res.json({
    data: await updateOffer(
      storeOf(req),
      req.params.id as string,
      req.body as OfferPatch,
      requestLocale(req),
    ),
  });
};

export const deleteOfferController: RequestHandler = async (req, res) => {
  await deleteOffer(storeOf(req), req.params.id as string);
  res.status(204).end();
};

export const bulkOffersController: RequestHandler = async (req, res) => {
  res.json({
    data: await bulkOffers(storeOf(req), req.body as BulkOffersInput),
  });
};

export const restoreOffersController: RequestHandler = async (req, res) => {
  res.json({
    data: await restoreOffers(storeOf(req), req.body as RestoreOffersInput),
  });
};

/** Both My products tabs page alike, with both tabs' counts. */
const productsPage =
  (list: typeof listSubmissions | typeof listSuggestions): RequestHandler =>
  async (req, res) => {
    const { page } = req.query as unknown as PageQuery;
    const store = storeOf(req);
    const [data, counts] = await Promise.all([
      list(store, page, requestLocale(req)),
      productTabCounts(store),
    ]);
    const total =
      list === listSubmissions ? counts.submissions : counts.suggestions;
    res.json({
      data,
      meta: {
        page,
        limit: PRODUCTS_PER_PAGE,
        total,
        totalPages: Math.ceil(total / PRODUCTS_PER_PAGE),
        counts,
      },
    });
  };

export const submissionsController = productsPage(listSubmissions);
export const suggestionsController = productsPage(listSuggestions);

export const submissionController: RequestHandler = async (req, res) => {
  res.json({
    data: await editableSubmission(storeOf(req), req.params.id as string),
  });
};

export const resubmitController: RequestHandler = async (req, res) => {
  res.json({
    data: await resubmitProduct(
      authOf(req).user,
      storeOf(req),
      req.params.id as string,
      req.body as NewProductInput,
      requestLocale(req),
    ),
  });
};

export const suggestController: RequestHandler = async (req, res) => {
  res.status(201).json({
    data: await suggestEdit(
      authOf(req).user,
      storeOf(req),
      req.params.id as string,
      req.body as SuggestionInput,
    ),
  });
};

export const shipmentsController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as ShipmentsQuery;
  const { data, total, counts } = await listShipments(
    storeOf(req),
    query,
    requestLocale(req),
  );
  const limit = SHIPMENTS_PER_PAGE;
  res.json({
    data,
    meta: {
      page: query.page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      counts,
    },
  });
};

/** Every shipment action answers with the shipment as it is now. */
const shipmentOf = async (req: Parameters<RequestHandler>[0]) => ({
  data: await getShipment(
    storeOf(req),
    req.params.id as string,
    requestLocale(req),
  ),
});

export const shipmentController: RequestHandler = async (req, res) => {
  res.json(await shipmentOf(req));
};

export const shipmentStatusController: RequestHandler = async (req, res) => {
  const { status, trackingNumber } = req.body as ShipmentStatusBody;
  await advanceShipment(
    storeOf(req),
    req.params.id as string,
    status,
    { by: "seller", userId: authOf(req).user._id },
    trackingNumber,
  );
  res.json(await shipmentOf(req));
};

export const trackingController: RequestHandler = async (req, res) => {
  const { trackingNumber } = req.body as TrackingBody;
  await setTracking(storeOf(req), req.params.id as string, trackingNumber);
  res.json(await shipmentOf(req));
};

export const sellerCancelController: RequestHandler = async (req, res) => {
  const { reason } = req.body as SellerCancelBody;
  // Out of the store's scope: 404 before anything moves.
  await getShipment(storeOf(req), req.params.id as string, "en");
  await cancelPaidShipment(
    req.params.id as string,
    { by: "seller", userId: authOf(req).user._id, note: reason },
    storeOf(req),
  );
  res.json(await shipmentOf(req));
};

export const trackingNumberController: RequestHandler = (_req, res) => {
  res.json({ data: { trackingNumber: generateTrackingNumber() } });
};

const pageMeta = (page: number, limit: number, total: number) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});

export const earningsController: RequestHandler = async (req, res) => {
  res.json({ data: await getEarnings(storeOf(req)) });
};

export const ledgerController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as LedgerQuery;
  const { data, total, empty } = await listLedger(storeOf(req), query);
  res.json({
    data,
    meta: { ...pageMeta(query.page, LEDGER_PER_PAGE, total), empty },
  });
};

export const withdrawalsController: RequestHandler = async (req, res) => {
  const { page } = req.query as unknown as PageQuery;
  const { data, total } = await listWithdrawals(storeOf(req), page);
  res.json({ data, meta: pageMeta(page, WITHDRAWALS_PER_PAGE, total) });
};

const KEY_HEADER = "Idempotency-Key";

export const requestWithdrawalController: RequestHandler = async (req, res) => {
  const key = depositKey.safeParse(req.get(KEY_HEADER));
  if (!key.success) {
    throw new ValidationError({ [KEY_HEADER]: "Must be a UUID" });
  }
  const data = await requestWithdrawal(
    authOf(req).user,
    storeOf(req),
    key.data,
    req.body as WithdrawalInput,
  );
  res.status(201).json({ data });
};

/** Whose codes: the store's, or the platform's under `/admin/discount-codes`
 * (`platformCodes`, 10L). */
const codesOf = (req: Parameters<RequestHandler>[0]) =>
  req.res?.locals.platformCodes ? null : storeOf(req);

export const codesController: RequestHandler = async (req, res) => {
  const { page } = req.query as unknown as PageQuery;
  const { data, total, stats } = await listCodes(
    codesOf(req),
    page,
    requestLocale(req),
  );
  res.json({
    data,
    meta: {
      page,
      limit: CODES_PER_PAGE,
      total,
      totalPages: Math.ceil(total / CODES_PER_PAGE),
      stats,
    },
  });
};

export const createCodeController: RequestHandler = async (req, res) => {
  res.status(201).json({
    data: await createCode(
      codesOf(req),
      req.body as NewCodeInput,
      requestLocale(req),
    ),
  });
};

export const updateCodeController: RequestHandler = async (req, res) => {
  res.json({
    data: await updateCode(
      codesOf(req),
      req.params.id as string,
      req.body as CodePatch,
      requestLocale(req),
    ),
  });
};

export const deleteCodeController: RequestHandler = async (req, res) => {
  await deleteCode(codesOf(req), req.params.id as string);
  res.status(204).end();
};

export const announceCodeController: RequestHandler = async (req, res) => {
  res.json({
    data: await announceCode(
      codesOf(req),
      req.params.id as string,
      requestLocale(req),
    ),
  });
};

export const audienceController: RequestHandler = async (req, res) => {
  res.json({ data: { count: await audienceSize(codesOf(req)) } });
};

export const codeScopeController: RequestHandler = async (req, res) => {
  res.json({
    data: await codeScope(
      codesOf(req),
      req.query as unknown as CodeScopeQuery,
      requestLocale(req),
    ),
  });
};

export const sellerReviewsController: RequestHandler = async (req, res) => {
  res.json(
    await listSellerReviews(
      storeOf(req),
      req.query as unknown as SellerReviewsQuery,
      requestLocale(req),
    ),
  );
};

export const sellerQuestionsController: RequestHandler = async (req, res) => {
  res.json(
    await listSellerQuestions(
      storeOf(req),
      req.query as unknown as SellerQuestionsQuery,
      requestLocale(req),
    ),
  );
};

export const reportController: RequestHandler = async (req, res) => {
  res.status(201).json({
    data: await reportPost(
      storeOf(req),
      authOf(req).user._id,
      req.body as ReportInput,
    ),
  });
};

export const storeSettingsController: RequestHandler = async (req, res) => {
  res.json({ data: await getStoreSettings(storeOf(req)) });
};

export const updateStoreController: RequestHandler = async (req, res) => {
  res.json({
    data: await updateStoreSettings(storeOf(req), req.body as StorePatch),
  });
};
