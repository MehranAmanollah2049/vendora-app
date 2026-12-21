import type { RequestHandler } from "express";

import { authOf } from "../../middleware/authenticate.js";
import type { AddressBody, AddressParams } from "./address.schemas.js";
import {
  createAddress,
  listAddresses,
  updateAddress,
} from "./address.service.js";

export const listAddressesController: RequestHandler = async (req, res) => {
  res.json({ data: await listAddresses(authOf(req).user._id) });
};

export const createAddressController: RequestHandler = async (req, res) => {
  const { user } = authOf(req);
  const address = await createAddress(user._id, req.body as AddressBody);
  res.status(201).json({ data: address });
};

export const updateAddressController: RequestHandler = async (req, res) => {
  const { user } = authOf(req);
  const { id } = req.params as AddressParams;
  const address = await updateAddress(user._id, id, req.body as AddressBody);
  res.json({ data: address });
};
