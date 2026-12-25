import { Router } from "express";

import { authenticate, authOf } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { rateLimit } from "../../middleware/rate-limit.js";
import { requireVerified } from "../../middleware/require-verified.js";
import { validate } from "../../middleware/validate.js";
import {
  depositController,
  getWalletController,
  transactionsController,
  verifyDepositController,
} from "./wallet.controller.js";
import {
  depositBody,
  depositParams,
  transactionsQuery,
  verifyDepositBody,
} from "./wallet.schemas.js";

export const walletRoutes = Router();

walletRoutes.get("/wallet", noStore, authenticate, getWalletController);

walletRoutes.get(
  "/wallet/transactions",
  noStore,
  authenticate,
  validate({ query: transactionsQuery }),
  transactionsController,
);

// Each one asks the payment provider, which has its own limit.
const byUser = (name: string, limit: number) =>
  rateLimit({ name, limit, windowSeconds: 15 * 60 }, (req) =>
    authOf(req).user._id.toHexString(),
  );

walletRoutes.post(
  "/wallet/deposits",
  noStore,
  authenticate,
  validate({ body: depositBody }),
  requireVerified(),
  byUser("deposit:user", 20),
  depositController,
);

walletRoutes.post(
  "/wallet/deposits/:id/verify",
  noStore,
  authenticate,
  validate({ params: depositParams, body: verifyDepositBody }),
  byUser("verify-deposit:user", 60),
  verifyDepositController,
);
