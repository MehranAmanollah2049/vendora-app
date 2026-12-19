import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { cachePublicly } from "../../lib/public-cache.js";
import { categoryTree } from "./category.service.js";

export const listCategoriesController: RequestHandler = async (req, res) => {
  const data = await categoryTree(requestLocale(req));
  cachePublicly(res).json({ data });
};
