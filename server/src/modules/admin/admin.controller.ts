import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import type { DashboardQuery } from "../seller/seller.schemas.js";
import type { AdminOrdersQuery, AdminShipmentsQuery } from "./admin.schemas.js";
import { adminDashboard, adminSummary } from "./dashboard.service.js";
import {
  ADMIN_ORDERS_PER_PAGE,
  getAdminOrder,
  listAdminOrders,
  listAdminShipments,
} from "./orders.service.js";

export const summaryController: RequestHandler = async (_req, res) => {
  res.json({ data: await adminSummary() });
};

export const dashboardController: RequestHandler = async (req, res) => {
  const { days } = req.query as unknown as DashboardQuery;
  res.json({ data: await adminDashboard(days) });
};

const pageMeta = (page: number, total: number) => ({
  page,
  limit: ADMIN_ORDERS_PER_PAGE,
  total,
  totalPages: Math.ceil(total / ADMIN_ORDERS_PER_PAGE),
});

export const ordersController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as AdminOrdersQuery;
  const { data, total, counts } = await listAdminOrders(query);
  res.json({ data, meta: { ...pageMeta(query.page, total), counts } });
};

export const shipmentsController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as AdminShipmentsQuery;
  const { data, total, counts, stores } = await listAdminShipments(query);
  res.json({ data, meta: { ...pageMeta(query.page, total), counts, stores } });
};

export const orderController: RequestHandler = async (req, res) => {
  res.json({
    data: await getAdminOrder(req.params.id as string, requestLocale(req)),
  });
};
