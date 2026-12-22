import type { LedgerEntryFields } from "./ledger-entry.model.js";

/** `GET /wallet` (PRD §7.3), cents. */
export type Wallet = {
  balance: number;
  last30Days: { toppedUp: number; spent: number; refunded: number };
};

/** One row of `GET /wallet/transactions`. */
export type Transaction = {
  id: string;
  kind: LedgerEntryFields["kind"];
  /** Cents, signed. */
  amount: number;
  /** What the wallet held right after it. */
  balance: number;
  at: Date;
  order: { id: string; number: string } | null;
  /** A refund of a cancelled shipment (else of a late card payment). */
  shipment: boolean;
};
