import type { RequestHandler } from "express";

import type { DashboardQuery } from "../seller/seller.schemas.js";
import { adminDashboard, adminSummary } from "./dashboard.service.js";

export const summaryController: RequestHandler = async (_req, res) => {
  res.json({ data: await adminSummary() });
};

export const dashboardController: RequestHandler = async (req, res) => {
  const { days } = req.query as unknown as DashboardQuery;
  res.json({ data: await adminDashboard(days) });
};
