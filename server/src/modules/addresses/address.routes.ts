import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { listAddressesController } from "./address.controller.js";

export const addressRoutes = Router();

addressRoutes.use("/addresses", noStore, authenticate);

addressRoutes.get("/addresses", listAddressesController);
