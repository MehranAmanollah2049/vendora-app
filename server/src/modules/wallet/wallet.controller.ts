import type { RequestHandler } from "express";

import { ValidationError } from "../../lib/errors.js";
import { requestLocale } from "../../lib/locale.js";
import { authOf } from "../../middleware/authenticate.js";
import { createDeposit, verifyDeposit } from "./deposit.service.js";
import {
  depositKey,
  type DepositBody,
  type DepositParams,
  type TransactionsQuery,
  type VerifyDepositBody,
} from "./wallet.schemas.js";
import {
  getWallet,
  listTransactions,
  TRANSACTIONS_PER_PAGE,
} from "./wallet.service.js";

const KEY_HEADER = "Idempotency-Key";

export const getWalletController: RequestHandler = async (req, res) => {
  res.json({ data: await getWallet(authOf(req).user._id) });
};

export const transactionsController: RequestHandler = async (req, res) => {
  const query = req.query as unknown as TransactionsQuery;
  const { data, total, empty } = await listTransactions(
    authOf(req).user._id,
    query,
  );
  const limit = TRANSACTIONS_PER_PAGE;
  res.json({
    data,
    meta: {
      page: query.page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      empty,
    },
  });
};

export const depositController: RequestHandler = async (req, res) => {
  const key = depositKey.safeParse(req.get(KEY_HEADER));
  if (!key.success) {
    throw new ValidationError({ [KEY_HEADER]: "Must be a UUID" });
  }
  const { amount } = req.body as DepositBody;
  const data = await createDeposit(
    authOf(req).user._id,
    key.data,
    amount,
    requestLocale(req),
  );
  res.status(201).json({ data });
};

export const verifyDepositController: RequestHandler = async (req, res) => {
  const { id } = req.params as DepositParams;
  const { failed } = req.body as VerifyDepositBody;
  const deposit = await verifyDeposit(authOf(req).user._id, id, failed);
  res.json({ data: { deposit } });
};
