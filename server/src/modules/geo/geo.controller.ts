import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import type { ReverseQuery, SearchQuery } from "./geo.schemas.js";
import {
  findPlaceAt,
  findPlaces,
  listCities,
  listCountries,
} from "./geo.service.js";

export const listCitiesController: RequestHandler = (req, res) => {
  res.json({ data: listCities(requestLocale(req)) });
};

export const listCountriesController: RequestHandler = (req, res) => {
  res.json({ data: listCountries(requestLocale(req)) });
};

export const searchController: RequestHandler = async (req, res) => {
  const { q } = req.query as unknown as SearchQuery;
  res.json({ data: await findPlaces(q, requestLocale(req)) });
};

export const reverseController: RequestHandler = async (req, res) => {
  const point = req.query as unknown as ReverseQuery;
  res.json({ data: await findPlaceAt(point, requestLocale(req)) });
};
