import { Router } from "express";

import { authenticate, authOf } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { Account } from "./account.model.js";
import { walletOf } from "./ledger.service.js";

export const walletRoutes = Router();

walletRoutes.get("/wallet", noStore, authenticate, async (req, res) => {
  const owner = walletOf(authOf(req).user._id);
  const account = await Account.findOne({ owner }).lean();
  res.json({ data: { balance: account?.available ?? 0 } });
});
