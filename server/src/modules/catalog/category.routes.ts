import { Router } from "express";

import { listCategoriesController } from "./category.controller.js";

export const categoryRoutes = Router();

categoryRoutes.get("/categories", listCategoriesController);
