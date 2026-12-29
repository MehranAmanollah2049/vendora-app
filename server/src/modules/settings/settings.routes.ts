import { Router } from "express";

import { demoController } from "./settings.controller.js";

export const settingsRoutes = Router();

settingsRoutes.get("/demo", demoController);
