import { Router } from "express";

import { validate } from "../../middleware/validate.js";
import { suggestController, trendingController } from "./search.controller.js";
import { suggestQuery } from "./search.schemas.js";

export const searchRoutes = Router();

searchRoutes.get(
  "/search/suggest",
  validate({ query: suggestQuery }),
  suggestController,
);
searchRoutes.get("/search/trending", trendingController);
