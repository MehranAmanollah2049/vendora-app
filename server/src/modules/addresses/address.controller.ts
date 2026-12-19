import type { RequestHandler } from "express";

import { authOf } from "../../middleware/authenticate.js";
import { listAddresses } from "./address.service.js";

export const listAddressesController: RequestHandler = async (req, res) => {
  res.json({ data: await listAddresses(authOf(req).user._id) });
};
