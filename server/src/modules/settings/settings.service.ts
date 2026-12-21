import mongoose from "mongoose";

/** What the shop needs of the settings (PRD §3.22). Money is cents. */
export type Settings = {
  commissionRate: number;
  shippingFee: number;
  /** A shipment ships free from here; `null`: never. */
  freeShippingOver: number | null;
  /** An unpaid order holds its stock this long. */
  paymentTimeoutMin: number;
};

const DEFAULTS: Settings = {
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
