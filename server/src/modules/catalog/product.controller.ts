import type { RequestHandler } from "express";

import { API_BASE_PATH } from "../../config/api.js";
import { requestLocale } from "../../lib/locale.js";
import { cachePublicly } from "../../lib/public-cache.js";
import { countSearch } from "../search/search.service.js";
import { productDetail } from "./product-detail.service.js";
import type {
  ListDealsQuery,
  ListProductsQuery,
} from "./product-list.schemas.js";
import { listDeals, listProducts } from "./product-list.service.js";

export const listProductsController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as ListProductsQuery;
  const { items, ...meta } = await listProducts(query, requestLocale(req));
  if (meta.total > 0) countSearch(query);
  cachePublicly(res).json({ data: items, meta });
};

export const listDealsController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as ListDealsQuery;
  const { items, ...meta } = await listDeals(query, requestLocale(req));
  // Never kept past the end of a deal that is in it.
  cachePublicly(res, meta.deals.nextEndsAt).json({ data: items, meta });
};

export const getProductController: RequestHandler = async (req, res) => {
  const found = await productDetail(
    req.params.idOrSlug as string,
    requestLocale(req),
  );
  if ("mergedInto" in found) {
    cachePublicly(res).redirect(
      308,
      `${API_BASE_PATH}/products/${found.mergedInto}`,
    );
    return;
  }
  // Never kept past the end of a sale that is in it.
  cachePublicly(res, found.nextSaleEnd).json({ data: found });
};
