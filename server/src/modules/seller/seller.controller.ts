import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { sellerDashboard, sellerSummary } from "./dashboard.service.js";
import { storeOf } from "./seller.guard.js";
import type {
  AddVariantInput,
  CatalogQuery,
  DashboardQuery,
  NewOffersInput,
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
