import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { cachePublicly } from "../../lib/public-cache.js";
import type { ListProductsQuery } from "./product-list.schemas.js";
import { listProducts } from "./product-list.service.js";

export const listProductsController: RequestHandler = async (req, res) => {
  const { items, ...meta } = await listProducts(
    req.query as unknown as ListProductsQuery,
    requestLocale(req),
  );
  cachePublicly(res).json({ data: items, meta });
};
