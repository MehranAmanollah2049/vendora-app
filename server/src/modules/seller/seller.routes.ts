import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import { dashboardController, summaryController } from "./seller.controller.js";
import { requireStore } from "./seller.guard.js";
import { dashboardQuery } from "./seller.schemas.js";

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
