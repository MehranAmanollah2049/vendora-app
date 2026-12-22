// The demo buyer's wallet, topped up once (PRD §3.12). shortcut: the only money
// in the demo, 12A makes the orders' ledger entries through the services.
import type { AccountFields } from "../../src/modules/wallet/account.model.js";
import type { LedgerEntryFields } from "../../src/modules/wallet/ledger-entry.model.js";
import type { SeedContext } from "../context.js";
import { DAY, oid } from "../ids.js";

const BALANCE = 50_000;

export function buildWallets(ctx: SeedContext): {
  accounts: AccountFields[];
  ledgerEntries: LedgerEntryFields[];
} {
  const user = oid("user:user@example.com").toHexString();
  const _id = oid(`account:${user}`);
  return {
    accounts: [{ _id, owner: `user:${user}`, available: BALANCE, pending: 0 }],
    ledgerEntries: [
      {
        _id: oid(`ledger-entry:${user}`),
        accountId: _id,
        bucket: "available",
        amount: BALANCE,
        balanceAfter: BALANCE,
        kind: "deposit",
        ref: {},
        at: new Date(ctx.now.getTime() - 5 * DAY),
      },
    ],
  };
}
