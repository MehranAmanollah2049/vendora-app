import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { cachePublicly } from "../../lib/public-cache.js";
import { homePage } from "./home.service.js";

export const homeController: RequestHandler = async (req, res) => {
  const data = await homePage(requestLocale(req));
  cachePublicly(res, data.dealsEndAt).json({ data });
};
