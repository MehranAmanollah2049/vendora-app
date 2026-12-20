import { Router } from "express";

import { validate } from "../../middleware/validate.js";
import { listDealsQuery, listProductsQuery } from "./product-list.schemas.js";
import {
  getProductController,
  listDealsController,
  listProductsController,
} from "./product.controller.js";

export const productRoutes = Router();

productRoutes.get(
  "/products",
  validate({ query: listProductsQuery }),
  listProductsController,
);

productRoutes.get(
  "/deals",
  validate({ query: listDealsQuery }),
  listDealsController,
);

productRoutes.get("/products/:idOrSlug", getProductController);
