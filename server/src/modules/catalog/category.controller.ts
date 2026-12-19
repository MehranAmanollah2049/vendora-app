import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { categoryTree } from "./category.service.js";

export const listCategoriesController: RequestHandler = async (req, res) => {
  const data = await categoryTree(requestLocale(req));
  // Vercel's CDN answers for a minute, then refreshes behind the scenes; one
  // copy per language. Set last, so an error is never cached.
  res
    .vary("Accept-Language")
    .set(
      "Cache-Control",
      "public, max-age=0, s-maxage=60, stale-while-revalidate=600",
    )
    .json({ data });
};
