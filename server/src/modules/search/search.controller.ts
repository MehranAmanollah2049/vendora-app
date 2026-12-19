import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { cachePublicly } from "../../lib/public-cache.js";
import type { SuggestQuery } from "./search.schemas.js";
import { suggest, trending } from "./search.service.js";

export const suggestController: RequestHandler = async (req, res) => {
  const { q } = req.query as unknown as SuggestQuery;
  const data = await suggest(q, requestLocale(req));
  cachePublicly(res).json({ data });
};

export const trendingController: RequestHandler = async (req, res) => {
  const data = await trending(requestLocale(req));
  cachePublicly(res).json({ data });
};
