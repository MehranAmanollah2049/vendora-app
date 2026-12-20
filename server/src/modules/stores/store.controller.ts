import type { Request, RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { cachePublicly } from "../../lib/public-cache.js";
import { authOf } from "../../middleware/authenticate.js";
import type { ListProductsQuery } from "../catalog/product-list.schemas.js";
import { listProducts } from "../catalog/product-list.service.js";
import type { ListStoresQuery } from "./store-list.schemas.js";
import { listStores } from "./store-list.service.js";
import {
  activeStore,
  likedStores,
  setStoreLike,
  storeDetail,
} from "./store-page.service.js";

const slugOf = (req: Request) => req.params.slug as string;

export const listStoresController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as ListStoresQuery;
  const { items, ...meta } = await listStores(query, requestLocale(req));
  cachePublicly(res).json({ data: items, meta });
};

export const getStoreController: RequestHandler = async (req, res) => {
  const data = await storeDetail(slugOf(req), requestLocale(req));
  cachePublicly(res).json({ data });
};

export const listStoreProductsController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as ListProductsQuery;
  const { _id } = await activeStore(slugOf(req));
  const { items, ...meta } = await listProducts(query, requestLocale(req), _id);
  cachePublicly(res).json({ data: items, meta });
};

export const likeStoreController: RequestHandler = async (req, res) => {
  const { user } = authOf(req);
  const liked = req.method === "PUT";
  res.json({ data: await setStoreLike(user._id, slugOf(req), liked) });
};

export const likedStoresController: RequestHandler = async (req, res) => {
  res.json({ data: await likedStores(authOf(req).user._id) });
};
