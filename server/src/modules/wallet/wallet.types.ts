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
  /** A top-up that moved no money: `failed` (declined or canceled) or
   * `processing` (the gateway still decides). */
  status: "done" | "failed" | "processing";
  /** What the wallet held right after it; `null` when it moved nothing. */
  balance: number | null;
  at: Date;
  order: { id: string; number: string } | null;
  /** A refund of a cancelled shipment (else of a late card payment). */
  shipment: boolean;
};
