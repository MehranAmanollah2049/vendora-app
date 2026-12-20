import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { cachePublicly } from "../../lib/public-cache.js";
import { brandDetail, brandIndex } from "./brand.service.js";

export const listBrandsController: RequestHandler = async (req, res) => {
  const data = await brandIndex(requestLocale(req));
  cachePublicly(res).json({ data });
};

export const getBrandController: RequestHandler<{ slug: string }> = async (
  req,
  res,
) => {
  const data = await brandDetail(req.params.slug, requestLocale(req));
  cachePublicly(res).json({ data });
};
