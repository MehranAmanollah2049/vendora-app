import { model, Schema, type Types } from "mongoose";

/** Whose money it is: a buyer's wallet, a store's earnings, or ours. */
export type AccountOwner = `user:${string}` | `store:${string}` | "platform";

/** A cached balance (PRD §3.12), in cents. Only `ledger.service.ts` changes
 * it, so it always equals the sum of its ledger entries. */
export type AccountFields = {
  _id: Types.ObjectId;
  owner: AccountOwner;
  available: number;
  /** Sold but not delivered yet. */
  pending: number;
};

const accountSchema = new Schema<AccountFields>({
  owner: { type: String, required: true, unique: true },
  available: { type: Number, default: 0 },
  pending: { type: Number, default: 0 },
});

export const Account = model<AccountFields>("Account", accountSchema);
