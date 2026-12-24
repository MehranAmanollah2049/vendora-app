import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import { dashboardQuery } from "../seller/seller.schemas.js";
import { dashboardController, summaryController } from "./admin.controller.js";
import { requireAdmin } from "./admin.guard.js";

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
