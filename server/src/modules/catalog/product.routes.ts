import { Router } from "express";

import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import {
  compareQuery,
  priceHistoryQuery,
  productParams,
} from "./product-detail.schemas.js";
import { listDealsQuery, listProductsQuery } from "./product-list.schemas.js";
import {
  compareProductsController,
  countViewController,
  getProductController,
  listDealsController,
  listProductsController,
  priceHistoryController,
  similarProductsController,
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

// Before the product itself: "compare" would be taken for a slug.
productRoutes.get(
  "/products/compare",
  validate({ query: compareQuery }),
  compareProductsController,
);

productRoutes.get("/products/:idOrSlug", getProductController);

productRoutes.get(
  "/products/:id/price-history",
  validate({ params: productParams, query: priceHistoryQuery }),
  priceHistoryController,
);

productRoutes.get(
  "/products/:id/similar",
  validate({ params: productParams }),
  similarProductsController,
);

// Its own request: the product itself is cached publicly (PRD §4.5).
productRoutes.post(
  "/products/:id/views",
  noStore,
  validate({ params: productParams }),
  countViewController,
);
