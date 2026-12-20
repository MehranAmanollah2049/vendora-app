import { Router } from "express";

import {
  getBrandController,
  listBrandsController,
} from "./brand.controller.js";

export const brandRoutes = Router();

brandRoutes.get("/brands", listBrandsController);
brandRoutes.get("/brands/:slug", getBrandController);
