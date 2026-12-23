// The demo buyer's wallet, topped up once (PRD §3.12), and the pending sale of
// each shipment still on its way, so a store can deliver it (9F). shortcut:
// delivered orders and the platform's commission have no entries; 12A makes
// every order's ledger entries through the services.
import type { ShipmentFields } from "../../src/modules/orders/shipment.model.js";
import type {
  AccountFields,
  AccountOwner,
} from "../../src/modules/wallet/account.model.js";
import type { LedgerEntryFields } from "../../src/modules/wallet/ledger-entry.model.js";
import type { SeedContext } from "../context.js";
import { DAY, oid } from "../ids.js";
import type { StoreDoc } from "./stores.js";

const BALANCE = 50_000;

export function buildWallets(
  ctx: SeedContext,
  shipments: ShipmentFields[],
  stores: StoreDoc[],
): {
  accounts: AccountFields[];
  ledgerEntries: LedgerEntryFields[];
} {
  const user = oid("user:user@example.com").toHexString();
  const _id = oid(`account:${user}`);
  const pending = new Map<AccountOwner, AccountFields>();
  const sales = shipments
    .filter((s) => ["paid", "checking", "sending"].includes(s.status))
    .map((s): LedgerEntryFields => {
      const platform = stores.find((x) => x._id.equals(s.storeId))?.isPlatform;
      const owner: AccountOwner = platform
        ? "platform"
        : `store:${s.storeId.toHexString()}`;
      const account = pending.get(owner) ?? {
        _id: oid(`account:${owner}`),
        owner,
        available: 0,
        pending: 0,
      };
      account.pending += s.sellerNet;
      pending.set(owner, account);
      return {
        _id: oid(`ledger-entry:${s._id.toHexString()}`),
        accountId: account._id,
        bucket: "pending",
        amount: s.sellerNet,
        balanceAfter: account.pending,
        kind: "sale_pending",
        ref: { orderId: s.orderId, shipmentId: s._id },
        at: s.history[0]!.at,
      };
    });
  return {
    accounts: [
      { _id, owner: `user:${user}`, available: BALANCE, pending: 0 },
      ...pending.values(),
    ],
    ledgerEntries: [
      ...sales,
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
