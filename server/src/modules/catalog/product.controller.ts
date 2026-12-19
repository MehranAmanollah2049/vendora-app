import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { cachePublicly } from "../../lib/public-cache.js";
import { listProducts } from "./product-list.service.js";

export const listProductsController: RequestHandler = async (req, res) => {
  const { items, nextCursor, total } = await listProducts(
    req.query,
    requestLocale(req),
  );
  cachePublicly(res).json({ data: items, meta: { nextCursor, total } });
};
