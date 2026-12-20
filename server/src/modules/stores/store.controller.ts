import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { cachePublicly } from "../../lib/public-cache.js";
import type { ListStoresQuery } from "./store-list.schemas.js";
import { listStores } from "./store-list.service.js";

export const listStoresController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as ListStoresQuery;
  const { items, ...meta } = await listStores(query, requestLocale(req));
  cachePublicly(res).json({ data: items, meta });
};
