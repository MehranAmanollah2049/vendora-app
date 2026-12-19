import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { listCities } from "./geo.service.js";

export const listCitiesController: RequestHandler = (req, res) => {
  res.json({ data: listCities(requestLocale(req)) });
};
