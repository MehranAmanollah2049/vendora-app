import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { sellerDashboard, sellerSummary } from "./dashboard.service.js";
import { storeOf } from "./seller.guard.js";
import type { DashboardQuery } from "./seller.schemas.js";

export const summaryController: RequestHandler = async (req, res) => {
  res.json({ data: await sellerSummary(storeOf(req)) });
};

export const dashboardController: RequestHandler = async (req, res) => {
  const { days } = req.query as unknown as DashboardQuery;
  res.json({
    data: await sellerDashboard(storeOf(req), days, requestLocale(req)),
  });
};
