import { Router } from "express";

import { validate } from "../../middleware/validate.js";
import { listProductsQuery } from "./product-list.schemas.js";
import { listProductsController } from "./product.controller.js";

export const productRoutes = Router();

productRoutes.get(
  "/products",
  validate({ query: listProductsQuery }),
  listProductsController,
);
