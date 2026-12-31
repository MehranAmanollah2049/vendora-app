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
  /** Hours between the story generator's batches (§4.26), 12-hour steps. */
  storyEveryHours: number;
};

const DEFAULTS: Settings = {
  autoProcess: { enabled: true, intervalSec: 10 },
  commissionRate: 0.05,
  shippingFee: 500,
  freeShippingOver: null,
  paymentTimeoutMin: 15,
  storyEveryHours: 36,
};

// shortcut: the raw collection, until settings have a model (the admin phase).
export const readSettings = async (): Promise<Settings> => ({
  ...DEFAULTS,
  ...(await mongoose.connection.collection<Settings>("settings").findOne()),
});

/** `GET /demo`: when the demo data was last reset. The seed writes the
 * settings and the reset stamps their `createdAt` again when it ends, so
 * browsers can drop what they kept from before it. `null` without seeded
 * settings. */
export async function demoResetAt(): Promise<Date | null> {
  const doc = await mongoose.connection
    .collection<{ createdAt?: Date }>("settings")
    .findOne({}, { projection: { createdAt: 1 } });
  return doc?.createdAt ?? null;
}

export type SettingsPatch = Partial<Omit<Settings, "autoProcess">> & {
  autoProcess?: Partial<Settings["autoProcess"]>;
};

/** Admin Settings (PRD §12.8): changes only what is sent; new orders and
 * shipments read it from then on. */
export async function updateSettings(patch: SettingsPatch): Promise<Settings> {
  const { autoProcess, ...rest } = patch;
  const $set: Record<string, unknown> = { ...rest };
  for (const [key, value] of Object.entries(autoProcess ?? {})) {
    $set[`autoProcess.${key}`] = value;
  }
  // The seed's document, or the defaults on a fresh database.
  const settings = mongoose.connection.collection("settings");
  if (!(await settings.findOne())) await settings.insertOne({ ...DEFAULTS });
  await settings.updateOne({}, { $set });
  return readSettings();
}
