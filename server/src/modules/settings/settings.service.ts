import mongoose from "mongoose";

/** What the shop needs of the settings (PRD §3.22). Money is cents. */
export type Settings = {
  /** PRD §4.13; only admins see it. */
  autoProcess: { enabled: boolean; intervalSec: number };
  commissionRate: number;
  shippingFee: number;
  /** A shipment ships free from here; `null`: never. */
  freeShippingOver: number | null;
  /** An unpaid order holds its stock this long. */
  paymentTimeoutMin: number;
};

const DEFAULTS: Settings = {
  autoProcess: { enabled: true, intervalSec: 10 },
  commissionRate: 0.05,
  shippingFee: 500,
  freeShippingOver: null,
  paymentTimeoutMin: 15,
};

// shortcut: the raw collection, until settings have a model (the admin phase).
export const readSettings = async (): Promise<Settings> => ({
  ...DEFAULTS,
  ...(await mongoose.connection.collection<Settings>("settings").findOne()),
});
