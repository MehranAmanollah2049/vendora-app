import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import {
  createListController,
  deleteListController,
  listListsController,
  removeItemController,
  renameListController,
  saveItemController,
} from "./list.controller.js";
import { itemParams, listNameBody, listParams } from "./list.schemas.js";

export const listRoutes = Router();

listRoutes.use("/lists", noStore, authenticate);

listRoutes
  .route("/lists")
  .get(listListsController)
  .post(validate({ body: listNameBody }), createListController);
listRoutes
  .route("/lists/:id")
  .patch(
    validate({ params: listParams, body: listNameBody }),
    renameListController,
  )
  .delete(validate({ params: listParams }), deleteListController);
listRoutes
  .route("/lists/:id/items/:productId")
  .put(validate({ params: itemParams }), saveItemController)
  .delete(validate({ params: itemParams }), removeItemController);
