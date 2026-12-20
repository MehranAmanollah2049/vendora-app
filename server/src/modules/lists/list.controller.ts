import type { RequestHandler } from "express";

import { authOf } from "../../middleware/authenticate.js";
import type { CreateListBody, ItemParams } from "./list.schemas.js";
import { createList, listLists, removeItem, saveItem } from "./list.service.js";

export const listListsController: RequestHandler = async (req, res) => {
  res.json({ data: await listLists(authOf(req).user._id) });
};

export const createListController: RequestHandler = async (req, res) => {
  const { name } = req.body as CreateListBody;
  res.status(201).json({ data: await createList(authOf(req).user._id, name) });
};

export const saveItemController: RequestHandler = async (req, res) => {
  const { id, productId } = req.params as ItemParams;
  await saveItem(authOf(req).user._id, id, productId);
  res.status(204).end();
};

export const removeItemController: RequestHandler = async (req, res) => {
  const { id, productId } = req.params as ItemParams;
  await removeItem(authOf(req).user._id, id, productId);
  res.status(204).end();
};
