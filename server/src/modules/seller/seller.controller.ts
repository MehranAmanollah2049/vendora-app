import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { authOf } from "../../middleware/authenticate.js";
import { sellerDashboard, sellerSummary } from "./dashboard.service.js";
import {
  categoryForm,
  createProduct,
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
import { storeOf } from "./seller.guard.js";
import type {
  AddVariantInput,
  BulkOffersInput,
  CatalogQuery,
  DashboardQuery,
  NewOffersInput,
  NewProductInput,
  OfferPatch,
  OffersQuery,
  RestoreOffersInput,
  TranslateInput,
} from "./seller.schemas.js";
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
