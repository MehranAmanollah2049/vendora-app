import { Router } from "express";

import { authenticate, authOf } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { Order } from "../orders/order.model.js";
import { Account } from "../wallet/account.model.js";
import { walletOf } from "../wallet/ledger.service.js";

export const summaryRoutes = Router();

/** The order tiles of the account home (PRD §12.6), by order status. */
const TILE = {
  paid: "inProgress",
  pending_payment: "unpaid",
  completed: "delivered",
  cancelled: "cancelled",
  expired: "cancelled",
} as const;

summaryRoutes.get("/me/summary", noStore, authenticate, async (req, res) => {
  const userId = authOf(req).user._id;
  const [account, groups] = await Promise.all([
    Account.findOne({ owner: walletOf(userId) }).lean(),
    Order.aggregate<{ _id: keyof typeof TILE; n: number }>([
      { $match: { userId } },
      { $group: { _id: "$status", n: { $sum: 1 } } },
    ]),
  ]);
  const orders = { inProgress: 0, unpaid: 0, delivered: 0, cancelled: 0 };
  for (const { _id, n } of groups) orders[TILE[_id]] += n;
  res.json({ data: { balance: account?.available ?? 0, orders } });
});
