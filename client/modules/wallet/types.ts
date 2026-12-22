// Written from PRD §7.3. Money is cents.

export type Wallet = {
  balance: number;
  last30Days: { toppedUp: number; spent: number; refunded: number };
};

export const TRANSACTION_TYPES = [
  "all",
  "deposit",
  "payment",
  "refund",
] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];
export const TRANSACTION_PERIODS = ["30d", "90d", "all"] as const;
export type TransactionPeriod = (typeof TRANSACTION_PERIODS)[number];

export type Transaction = {
  id: string;
  /** The ledger kind: `deposit`, `order_payment`, `order_refund`, … */
  kind: string;
  /** Signed. */
  amount: number;
  /** What the wallet held right after it. */
  balance: number;
  at: string;
  order: { id: string; number: string } | null;
  /** A refund of a cancelled shipment. */
  shipment: boolean;
};

export type Deposit = {
  id: string;
  amount: number;
  status: "pending" | "paid";
};

export type TransactionsMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  /** The wallet has no entries at all. */
  empty: boolean;
};
