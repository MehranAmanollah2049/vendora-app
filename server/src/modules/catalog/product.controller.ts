import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { cachePublicly } from "../../lib/public-cache.js";
import { countSearch } from "../search/search.service.js";
import type { ListProductsQuery } from "./product-list.schemas.js";
import { listProducts } from "./product-list.service.js";

export const listProductsController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as ListProductsQuery;
  const { items, ...meta } = await listProducts(query, requestLocale(req));
  if (meta.total > 0) countSearch(query);
  cachePublicly(res).json({ data: items, meta });
};
