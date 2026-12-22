import type { RequestHandler } from "express";

import { authOf } from "../../middleware/authenticate.js";
import type { AddressBody, AddressParams } from "./address.schemas.js";
import {
  createAddress,
  deleteAddress,
  listAddresses,
  setDefaultAddress,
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

export const deleteAddressController: RequestHandler = async (req, res) => {
  const { id } = req.params as AddressParams;
  await deleteAddress(authOf(req).user._id, id);
  res.status(204).end();
};

export const setDefaultAddressController: RequestHandler = async (req, res) => {
  const { id } = req.params as AddressParams;
  res.json({ data: await setDefaultAddress(authOf(req).user._id, id) });
};
