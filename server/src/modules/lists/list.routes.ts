import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import {
  createListController,
  listListsController,
  removeItemController,
  saveItemController,
} from "./list.controller.js";
import { createListBody, itemParams } from "./list.schemas.js";

export const listRoutes = Router();

listRoutes.use("/lists", noStore, authenticate);

listRoutes
  .route("/lists")
  .get(listListsController)
  .post(validate({ body: createListBody }), createListController);
listRoutes
  .route("/lists/:id/items/:productId")
  .put(validate({ params: itemParams }), saveItemController)
  .delete(validate({ params: itemParams }), removeItemController);
