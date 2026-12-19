import { Router } from "express";

import { homeController } from "./home.controller.js";

export const homeRoutes = Router();

homeRoutes.get("/home", homeController);
