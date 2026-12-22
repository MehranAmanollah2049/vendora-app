import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { authOf } from "../../middleware/authenticate.js";
import type {
  ItemParams,
  ListNameBody,
  ListParams,
  MoveBody,
} from "./list.schemas.js";
import {
  createList,
  deleteList,
  listItems,
  listLists,
  moveItem,
  removeItem,
  renameList,
  saveItem,
} from "./list.service.js";

export const listListsController: RequestHandler = async (req, res) => {
  res.json({ data: await listLists(authOf(req).user._id) });
};

export const createListController: RequestHandler = async (req, res) => {
  const { name } = req.body as ListNameBody;
  res.status(201).json({ data: await createList(authOf(req).user._id, name) });
};

export const listItemsController: RequestHandler = async (req, res) => {
  const { id } = req.params as ListParams;
  res.json({
    data: await listItems(authOf(req).user._id, id, requestLocale(req)),
  });
};

export const moveItemController: RequestHandler = async (req, res) => {
  const { id, productId } = req.params as ItemParams;
  const { toListId } = req.body as MoveBody;
  await moveItem(authOf(req).user._id, id, productId, toListId);
  res.status(204).end();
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

export const renameListController: RequestHandler = async (req, res) => {
  const { id } = req.params as ListParams;
  const { name } = req.body as ListNameBody;
  res.json({ data: await renameList(authOf(req).user._id, id, name) });
};

export const deleteListController: RequestHandler = async (req, res) => {
  const { id } = req.params as ListParams;
  await deleteList(authOf(req).user._id, id);
  res.status(204).end();
};
