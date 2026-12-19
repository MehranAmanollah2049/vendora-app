import { Router } from "express";

import { listCitiesController } from "./geo.controller.js";

export const geoRoutes = Router();

geoRoutes.get("/geo/cities", listCitiesController);
