// The demo buyer's wallet, topped up once (PRD §3.12), and every paid
// shipment's money as the services post it: the sale pending, then released
// on delivery or reversed on cancel, and the platform's commission and
// shipping (9G), so stores show a real Available and Pending. shortcut: card
// payments and buyer refunds have no entries; 12A makes every order's ledger
// entries through the services.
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
  const accounts = new Map<AccountOwner, AccountFields>();
  const accountOf = (owner: AccountOwner) => {
    const account = accounts.get(owner) ?? {
      _id: oid(`account:${owner}`),
      owner,
      available: 0,
      pending: 0,
    };
    accounts.set(owner, account);
    return account;
  };
  const entries: LedgerEntryFields[] = [];
  const post = (
    tag: string,
    owner: AccountOwner,
    bucket: LedgerEntryFields["bucket"],
    amount: number,
    kind: LedgerEntryFields["kind"],
    ref: LedgerEntryFields["ref"],
    at: Date,
  ) => {
    if (amount === 0) return;
    entries.push({
      _id: oid(`ledger-entry:${tag}`),
      accountId: accountOf(owner)._id,
      bucket,
      amount,
      balanceAfter: 0,
      kind,
      ref,
      at,
    });
  };

  post(
    user,
    `user:${user}`,
    "available",
    BALANCE,
    "deposit",
    {},
    new Date(ctx.now.getTime() - 5 * DAY),
  );
  for (const s of shipments) {
    const paid = s.history.find((h) => h.status === "paid");
    if (!paid) continue;
    const id = s._id.toHexString();
    const owner: AccountOwner = stores.find((x) => x._id.equals(s.storeId))
      ?.isPlatform
      ? "platform"
      : `store:${s.storeId.toHexString()}`;
    const ref = { orderId: s.orderId, shipmentId: s._id };
    const platform = [
      ["commission", s.commission],
      ["shipping_fee", s.shippingFee],
      ["platform_discount", -s.platformDiscount],
    ] as const;
    // The first keeps its old id: 9F's tests and links know it.
    post(id, owner, "pending", s.sellerNet, "sale_pending", ref, paid.at);
    for (const [kind, amount] of platform) {
      post(
        `${id}:${kind}`,
        "platform",
        "available",
        amount,
        kind,
        ref,
        paid.at,
      );
    }
    const end = s.history.find(
      (h) => h.status === "delivered" || h.status === "cancelled",
    );
    if (end?.status === "delivered") {
      const kind = "sale_released";
      post(`${id}:released`, owner, "pending", -s.sellerNet, kind, ref, end.at);
      post(
        `${id}:available`,
        owner,
        "available",
        s.sellerNet,
        kind,
        ref,
        end.at,
      );
    }
    if (end?.status === "cancelled") {
      post(
        `${id}:reversed`,
        owner,
        "pending",
        -s.sellerNet,
        "sale_reversed",
        ref,
        end.at,
      );
      for (const [kind, amount] of platform) {
        post(
          `${id}:${kind}:back`,
          "platform",
          "available",
          -amount,
          kind,
          ref,
          end.at,
        );
      }
    }
  }

  // Balances run in time order, as they were posted.
  entries.sort((x, y) => x.at.getTime() - y.at.getTime());
  const byId = new Map(
    [...accounts.values()].map((a) => [a._id.toHexString(), a]),
  );
  for (const e of entries) {
    const account = byId.get(e.accountId.toHexString())!;
    account[e.bucket] += e.amount;
    e.balanceAfter = account[e.bucket];
  }
  return { accounts: [...accounts.values()], ledgerEntries: entries };
}
