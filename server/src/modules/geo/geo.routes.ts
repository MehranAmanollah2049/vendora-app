import { Router, type Request } from "express";

import { authenticate, authOf } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { rateLimit } from "../../middleware/rate-limit.js";
import { validate } from "../../middleware/validate.js";
import {
  listCitiesController,
  listCountriesController,
  reverseController,
  searchController,
} from "./geo.controller.js";
import { reverseQuery, searchQuery } from "./geo.schemas.js";

export const geoRoutes = Router();

geoRoutes.get("/geo/cities", listCitiesController);
geoRoutes.get("/geo/countries", listCountriesController);

// Everyone shares one request a second to Nominatim (PRD §4.22), so nobody
// may take it all.
const lookups = rateLimit(
  { name: "geo:user", limit: 30, windowSeconds: 60 },
  (req: Request) => authOf(req).user._id.toHexString(),
);
geoRoutes.get(
  "/geo/search",
  noStore,
  authenticate,
  validate({ query: searchQuery }),
  lookups,
  searchController,
);
geoRoutes.get(
  "/geo/reverse",
  noStore,
  authenticate,
  validate({ query: reverseQuery }),
  lookups,
  reverseController,
);
